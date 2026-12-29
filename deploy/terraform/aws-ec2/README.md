# MemTrace en una EC2

Terraform que crea una instancia con k3s e instala el chart de `deploy/helm/memtrace`. La guía de uso está en
[docs-site/platform/aws-ec2.md](../../../docs-site/platform/aws-ec2.md).

```bash
terraform init && terraform apply
```

Para quien lo mantiene:

- `install.sh` (generado por `bootstrap.sh`) clona el tag `memtrace_version`: el chart y las imágenes son siempre de la misma versión.
  Al publicar una versión, sube el valor por defecto en `variables.tf`.
- Los valores que escribe `bootstrap.sh` deben existir en el `values.yaml` de esa versión.
- `user_data` y la AMI están en `ignore_changes` para no reemplazar la instancia (los datos viven en su disco). Un cambio en
  `bootstrap.sh` solo afecta a instalaciones nuevas.
- El estado queda en local y contiene la clave IAM de las copias: no lo subas a git.
