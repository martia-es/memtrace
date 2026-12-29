# Deploy on AWS EC2

The Terraform in `deploy/terraform/aws-ec2` creates one EC2 instance, installs [k3s](https://k3s.io) on it and runs MemTrace with the [Helm chart](/platform/operations#install-with-helm). You get HTTPS, daily backups to S3 and no open SSH port.

::: warning One machine
This is not high availability: if the instance fails, MemTrace is down until you restore it. The databases live on its disk, and backups in S3 are what survives.
:::

## What it costs

A new AWS account on the **free plan** gets USD 100 in credits, up to USD 200 after some onboarding tasks, for at most 6 months. The default `m7i-flex.large` (2 vCPU, 8 GB) is eligible, but it is not free: with its disk and public IP, expect the credits to last about one to two and a half months. Check the current prices and your remaining credits in the AWS billing console.

::: danger Upgrade before the credits run out
When the free plan ends, AWS closes the account and MemTrace stops. To keep your data, switch the account to the paid plan before that. Then you can set `instance_type = "t3.xlarge"` (4 vCPU, 16 GB, the suggested size for real use) and run `terraform apply`: the instance restarts and keeps its disk and IP.
:::

## Before you start

- [Terraform](https://developer.hashicorp.com/terraform/install) 1.5 or later.
- The [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) with credentials that can create EC2, S3, IAM and SSM resources, and the [Session Manager plugin](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html).
- A login provider: Google, Microsoft or any OIDC provider.

## 1. Create the machine

```bash
cd deploy/terraform/aws-ec2
cp terraform.tfvars.example terraform.tfvars   # optional
terraform init
terraform apply
```

The outputs give you the `url`, the `redirect_uris` and the `shell` command. Without a domain the URL is `https://<public-ip>.sslip.io`. With your own, set `domain` and create an `A` record pointing to `public_ip`.

Terraform keeps its state in that folder, including the key of the backup user. Do not commit it, and do not lose it: it is how you change or delete these resources later.

## 2. Register the login

In your provider, create an OAuth application with the redirect URI from `redirect_uris`. See [who can sign in](/platform/access-control#who-can-sign-in).

## 3. Install MemTrace

Wait about five minutes after `apply`, then open a shell with the `shell` command and run:

```bash
sudo cloud-init status --wait
sudo nano /opt/memtrace/my-values.yaml   # login keys and allowedDomains
sudo /opt/memtrace/install.sh
```

Set `allowedDomains`: the server is on the internet, and with it empty anyone with an account in your provider can sign in. The script stops until you set it.

Open the URL and sign in. The first user to create an organization is its `org_admin`. Your agents send traces to `https://<your-host>/api/v1/ingest` with an API key from the dashboard.

The certificate can take a couple of minutes. If it does not arrive, check `sudo k3s kubectl -n memtrace describe certificate`.

## Backups

Postgres and ClickHouse are backed up every day to the S3 bucket in `backup_bucket`, and kept for 30 days (`backup_retention_days`). To run one now:

```bash
sudo k3s kubectl -n memtrace create job --from=cronjob/postgres-backup postgres-backup-now
sudo k3s kubectl -n memtrace create job --from=cronjob/clickhouse-backup clickhouse-backup-now
```

To restore, follow [backups and restore](/platform/operations#backups-and-restore).

## Update

Change `MEMTRACE_VERSION` in `/etc/memtrace.env` to the new release tag and run `sudo /opt/memtrace/install.sh`.

## Delete everything

Set `termination_protection = false`, run `terraform apply` and then `terraform destroy`. Empty the backup bucket first: Terraform does not delete a bucket with files. **This deletes the data.**
