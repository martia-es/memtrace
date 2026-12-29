# Desplegar en AWS EC2

El Terraform de `deploy/terraform/aws-ec2` crea una instancia EC2, instala [k3s](https://k3s.io) en ella y ejecuta MemTrace con el [chart de Helm](/es/platform/operations). Tienes HTTPS, copias diarias a S3 y ningún puerto SSH abierto.

::: warning Una sola máquina
No hay alta disponibilidad: si la instancia falla, MemTrace no responde hasta que la recuperes. Las bases de datos viven en su disco y lo que sobrevive son las copias en S3.
:::

## Cuánto cuesta

Una cuenta nueva de AWS en el **plan gratuito** recibe 100 USD de crédito, hasta 200 USD completando algunas tareas iniciales, durante 6 meses como máximo. La `m7i-flex.large` por defecto (2 vCPU, 8 GB) está incluida, pero no es gratis: con el disco y la IP pública, el crédito dura aproximadamente entre un mes y dos meses y medio. Consulta los precios actuales y el crédito que te queda en la consola de facturación de AWS.

::: danger Pasa a pago antes de agotar el crédito
Cuando termina el plan gratuito, AWS cierra la cuenta y MemTrace se para. Para conservar los datos, cambia la cuenta al plan de pago antes. Después puedes poner `instance_type = "t3.xlarge"` (4 vCPU, 16 GB, el tamaño recomendado para uso real) y ejecutar `terraform apply`: la instancia se reinicia y conserva disco e IP.
:::

## Antes de empezar

- [Terraform](https://developer.hashicorp.com/terraform/install) 1.5 o posterior.
- La [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) con credenciales que puedan crear recursos de EC2, S3, IAM y SSM, y el [plugin de Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html).
- Un proveedor de login: Google, Microsoft o cualquier proveedor OIDC.

## 1. Crear la máquina

```bash
cd deploy/terraform/aws-ec2
cp terraform.tfvars.example terraform.tfvars   # opcional
terraform init
terraform apply
```

Las salidas te dan la `url`, las `redirect_uris` y el comando `shell`. Sin dominio, la URL es `https://<ip-publica>.sslip.io`. Con el tuyo, rellena `domain` y crea un registro `A` que apunte a `public_ip`.

Terraform guarda su estado en esa carpeta, incluida la clave del usuario de las copias. No lo subas a git ni lo pierdas: es lo que permite cambiar o borrar estos recursos después.

## 2. Registrar el login

En tu proveedor, crea una aplicación OAuth con la URI de redirección de `redirect_uris`.

## 3. Instalar MemTrace

Espera unos cinco minutos tras el `apply`, abre una terminal con el comando `shell` y ejecuta:

```bash
sudo cloud-init status --wait
sudo nano /opt/memtrace/my-values.yaml   # claves de login y allowedDomains
sudo /opt/memtrace/install.sh
```

Rellena `allowedDomains`: el servidor está en internet y, si queda vacío, cualquiera con una cuenta en tu proveedor puede entrar. El script se detiene hasta que lo rellenes.

Abre la URL e inicia sesión. Quien crea una organización es su `org_admin`. Tus agentes envían las trazas a `https://<tu-host>/api/v1/ingest` con una API key del dashboard.

El certificado puede tardar un par de minutos. Si no llega, revisa `sudo k3s kubectl -n memtrace describe certificate`.

## Copias de seguridad

Postgres y ClickHouse se copian cada día al bucket S3 de `backup_bucket` y se conservan 30 días (`backup_retention_days`). Para lanzar una ahora:

```bash
sudo k3s kubectl -n memtrace create job --from=cronjob/postgres-backup postgres-backup-now
sudo k3s kubectl -n memtrace create job --from=cronjob/clickhouse-backup clickhouse-backup-now
```

Para restaurar, sigue la sección de copias de [Operación](/es/platform/operations).

## Actualizar

Cambia `MEMTRACE_VERSION` en `/etc/memtrace.env` por el nuevo tag de versión y ejecuta `sudo /opt/memtrace/install.sh`.

## Borrarlo todo

Pon `termination_protection = false`, ejecuta `terraform apply` y después `terraform destroy`. Vacía antes el bucket de copias: Terraform no borra un bucket con ficheros. **Esto borra los datos.**
