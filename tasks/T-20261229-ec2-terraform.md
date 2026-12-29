---
id: T-20261229-ec2-terraform
status: in_progress
phase: Operación en producción (F8, ADR-096)
review: human
files:
  - deploy/terraform/aws-ec2/
  - docs-site/platform/aws-ec2.md
  - docs-site/es/platform/aws-ec2.md
  - docs-site/.vitepress/
  - .gitignore
approved_by: Marta
approved_on: 2026-12-29
fingerprint: d7f8065ba30d
sessions: c3ce1bf1-810a-4c7d-9115-a50d9a8fb311
---
# Desplegar MemTrace en una EC2 con Terraform

## Request
"¿Me ayudas a preparar el despliegue para EC2?" · "para uso real. Quiero el terraform que cree la máquina y quiero poder probarlo con prueba gratuita de AWS"

## Clarifications
- Q: ¿Tienes un dominio? | A: No tengo dominio | by: Marta
- Q: El plan gratuito se agota y la cuenta se cierra. ¿Cómo lo enfocamos? | A: Probar gratis y luego pagar | by: Marta
- Q: ¿Dónde quieres las copias de seguridad? | A: En un bucket S3 | by: Marta
- Q: ¿Con qué iniciarán sesión los usuarios? | A: Google, Microsoft, Otro SSO (OIDC) | by: Marta
- Q: La v0.5.0 publicada no incluye OIDC. ¿Qué despliega el Terraform? | A: Publicar v0.6.0 | by: Marta

## Target shape
El Terraform instala el chart y las imágenes del tag `v0.6.0` (variable `memtrace_version`). La publicación de ese tag es otra tarea (T-20261229-release-060); el `terraform apply` real espera a ella.

```
deploy/terraform/aws-ec2/
  main.tf         EC2, disco, IP fija, firewall (80/443), bucket S3 e IAM
  variables.tf    region, instance_type (m7i-flex.large), domain (vacío = <ip>.sslip.io)
  outputs.tf      URL, comando para entrar, redirect URIs del login
  bootstrap.sh    instala k3s, Helm y cert-manager; prepara values.yaml e install.sh
  terraform.tfvars.example
  README.md
docs-site/{,es/}platform/aws-ec2.md
```
Uso:
```
terraform apply
aws ssm start-session --target <id>
sudo nano /opt/memtrace/my-values.yaml   # claves de Google/Microsoft/OIDC
sudo /opt/memtrace/install.sh            # abre https://<ip>.sslip.io
```

## Decisions
- Una sola máquina con k3s y el chart de Helm existente; el chart no se modifica.
- HTTPS con Let's Encrypt sobre `<ip>.sslip.io`; con dominio propio basta cambiar `domain` (no hay dominio hoy).
- `instance_type` es variable: m7i-flex.large para la prueba, t3.xlarge al pasar a pago.
- Copias a un bucket S3 creado por Terraform.

## Acceptance criteria
- [x] `terraform fmt -check` y `terraform validate` pasan | evidence: Terraform 1.9.8, fmt sin cambios y "The configuration is valid"
- [x] El chart renderiza con los valores generados (`helm template`) | evidence: helm=0 con el chart de esta rama (main), Ingress y AUTH_URL con el host
- [ ] Marta hace `terraform apply` en su cuenta, abre la URL con HTTPS y entra con un login
- [ ] Una copia de seguridad aparece en el bucket
- [x] La guía está en inglés y español, con los costes y el aviso del plan gratuito | evidence: `npm run build` de docs-site completo y check-md-links OK

## Assumptions
- [ ] Acceso por AWS SSM, sin abrir el puerto SSH
- [ ] Región por defecto eu-west-1, Ubuntu 24.04, disco de 100 GB
- [ ] Las claves de login se escriben en la máquina, no en Terraform
- [ ] S3 con un usuario IAM limitado al bucket (su clave queda en el estado de Terraform), porque el chart pide clave
- [ ] Estado de Terraform en local, ignorado por git
- [ ] `install.sh` no instala sin un login configurado ni sin `allowedDomains` (salvo `ALLOW_ANY_DOMAIN=1`)
- [ ] Protección contra borrado de la instancia activada por defecto; copias en S3 30 días
- [ ] La clave de las copias llega a la máquina por SSM Parameter Store, no por `user_data`
- [ ] 4 GB de swap, HTTP redirige a HTTPS, cert-manager v1.16.2, k3s y Helm en su versión estable

## Next step
Publicar v0.6.0 (T-20261229-release-060); después Marta hace `terraform apply` y marca los dos criterios pendientes. Sin probar nada contra AWS real.

## History
