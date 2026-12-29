# MemTrace on one EC2 instance

Terraform that creates an instance with k3s and installs the chart in `deploy/helm/memtrace`. The user guide is
[docs-site/platform/aws-ec2.md](../../../docs-site/platform/aws-ec2.md) ([Spanish](../../../docs-site/es/platform/aws-ec2.md)).

```bash
terraform init && terraform apply
```

For maintainers:

- `install.sh` (written by `bootstrap.sh`) clones the `memtrace_version` tag, so the chart and the images always match.
  When you publish a release, raise the default in `variables.tf`.
- The values that `bootstrap.sh` writes must exist in the `values.yaml` of that release.
- `user_data` and the AMI are in `ignore_changes` so the instance is not replaced (the data lives on its disk). A change in
  `bootstrap.sh` only affects new installations.
- The state is local and holds the IAM key used for backups: never commit it.
