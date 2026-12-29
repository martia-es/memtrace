# First boot of the instance. main.tf prepends the shebang and writes /etc/memtrace.env.
# Log: /var/log/cloud-init-output.log
set -euo pipefail
source /etc/memtrace.env
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml

CERT_MANAGER_VERSION=v1.16.2
fetch() { curl -fsSL --retry 10 --retry-delay 6 --retry-all-errors "$@"; }

# Swap as a cushion against memory spikes on 8 GB instances
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

apt-get update
apt-get install -y git
snap install aws-cli --classic

# k3s brings the Traefik ingress, a default StorageClass and NetworkPolicy enforcement
fetch https://get.k3s.io | INSTALL_K3S_CHANNEL=stable sh -
fetch https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash

kubectl wait --for=condition=Ready node --all --timeout=300s
kubectl apply -f "https://github.com/cert-manager/cert-manager/releases/download/$CERT_MANAGER_VERSION/cert-manager.yaml"
kubectl -n cert-manager rollout status deployment/cert-manager-webhook --timeout=600s

mkdir -p /opt/memtrace
chmod 700 /opt/memtrace

key=$(/snap/bin/aws ssm get-parameter --region "$AWS_REGION" --name "$BACKUP_KEY_PARAMETER" \
  --with-decryption --query Parameter.Value --output text)
access_key=$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["accessKeyId"])' "$key")
secret_key=$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["secretAccessKey"])' "$key")

# Never overwritten: it holds what you type
if [ ! -f /opt/memtrace/my-values.yaml ]; then
  umask 077
  cat >/opt/memtrace/my-values.yaml <<EOF
publicUrl: https://$MEMTRACE_HOST

secrets:
  oauth:
    # Who can sign in, for example "company.com". Empty lets ANYONE with an account in
    # your provider create an organization on this server.
    allowedDomains: ""
    # Fill in the providers you use
    googleClientId: ""
    googleClientSecret: ""
    microsoftApplicationId: ""
    microsoftTenantId: ""
    microsoftClientSecret: ""
    oidcIssuer: ""
    oidcClientId: ""
    oidcClientSecret: ""
    oidcName: ""
  resend:            # invitation and alert emails (optional)
    apiKey: ""
    emailFrom: ""

ingress:
  enabled: true
  className: traefik
  host: $MEMTRACE_HOST
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt
    traefik.ingress.kubernetes.io/router.middlewares: memtrace-redirect-https@kubernetescrd
  tls:
    secretName: memtrace-tls

# k3s defaults
networkPolicy:
  ingressNamespace: kube-system
  internalCidrs: [10.42.0.0/16, 10.43.0.0/16]

storage:
  clickhouse: { size: 50Gi }
  postgres: { size: 10Gi }

backup:
  s3:
    bucket: $BACKUP_BUCKET
    region: $AWS_REGION
    accessKeyId: $access_key
    secretAccessKey: $secret_key
EOF
fi

cat >/opt/memtrace/cluster.yaml <<EOF
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: "$ACME_EMAIL"
    privateKeySecretRef:
      name: letsencrypt-account
    solvers:
      - http01:
          ingress:
            ingressClassName: traefik
---
apiVersion: v1
kind: Namespace
metadata:
  name: memtrace
---
apiVersion: traefik.io/v1alpha1
kind: Middleware
metadata:
  name: redirect-https
  namespace: memtrace
spec:
  redirectScheme:
    scheme: https
    permanent: true
---
# The chart denies all traffic by default: let Traefik reach the certificate challenge pod
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: acme-solver
  namespace: memtrace
spec:
  podSelector:
    matchLabels: { acme.cert-manager.io/http01-solver: "true" }
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels: { kubernetes.io/metadata.name: kube-system }
      ports:
        - { protocol: TCP, port: 8089 }
EOF

cat >/opt/memtrace/install.sh <<'EOF'
#!/usr/bin/env bash
# Installs or updates MemTrace with /opt/memtrace/my-values.yaml. Safe to run again.
set -euo pipefail
source /etc/memtrace.env
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
values=/opt/memtrace/my-values.yaml

has() { grep -Eq "^\s*$1:\s*[\"']?[^\"' #]" "$values"; }
if ! has googleClientId && ! has microsoftApplicationId && ! has oidcClientId; then
  echo "Fill in at least one login provider in $values" >&2
  exit 1
fi
if ! has allowedDomains && [ "${ALLOW_ANY_DOMAIN:-}" != "1" ]; then
  echo "Set allowedDomains in $values, or run with ALLOW_ANY_DOMAIN=1 to let anyone sign in" >&2
  exit 1
fi

src=/opt/memtrace/src
rm -rf "$src"
git clone --depth 1 --branch "$MEMTRACE_VERSION" https://github.com/martia-es/memtrace "$src"

kubectl apply -f /opt/memtrace/cluster.yaml
# No --wait: one volume stays Pending until its first job runs
helm upgrade --install memtrace "$src/deploy/helm/memtrace" -n memtrace -f "$values"
kubectl -n memtrace rollout status deployment/api --timeout=900s
kubectl -n memtrace rollout status deployment/dashboard --timeout=600s
echo "MemTrace is at https://$MEMTRACE_HOST"
EOF
chmod 700 /opt/memtrace/install.sh

echo "Ready: edit /opt/memtrace/my-values.yaml and run sudo /opt/memtrace/install.sh"
