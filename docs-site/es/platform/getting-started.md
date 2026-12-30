# Ejecútalo en local

El stack se ejecuta en un clúster local de Kubernetes ([kind](https://kind.sigs.k8s.io/)).

## ¿Solo quieres probarlo? Usa la demo (sin Kubernetes) {#just-trying-it-use-the-demo-no-kubernetes}

Si solo quieres echar un vistazo, ejecuta todo el stack con Docker Compose. Necesitas Docker con Compose v2 y unos 4 GB de memoria libre:

```bash
make demo
```

El primer arranque construye las imágenes y tarda unos minutos. Después abre `http://localhost:8080` y haz clic en **Try the demo**: entras como usuario de demo, sin cuenta de Google ni de Microsoft. Envía traces con la clave de API de demo `mtk_demo_memtrace_local_only`. Párala con `make demo-down`, o borra sus datos con `make demo-reset`.

Para comprobar por ti que los datos personales no se guardan, ejecuta `make demo-pii` ([cómo leer el resultado](/es/platform/data-protection#check-it-yourself)).

La demo es para probar MemTrace, no para instalarlo: tiene las contraseñas de desarrollo, una clave de API pública y ningún job programado. Para desarrollar usa la instalación en Kubernetes de abajo, y para un clúster compartido usa el chart de Helm ([Instalar con Helm](/es/platform/operations#install-with-helm)).

## Requisitos {#requirements}

- Docker o Podman (en macOS con Podman: `podman machine start`)
- `kind`
- `kubectl`

## Arranque {#start}

Desde la raíz del repositorio:

```bash
make up
```

Esto crea el clúster, construye y carga las imágenes de la API y del dashboard, despliega todo, aplica las migraciones de la base de datos, espera a que esté sano y redirige los puertos.

| Servicio | Dirección |
|---|---|
| Dashboard | `http://localhost:8080` |
| Ingesta OTLP/HTTP (necesita una clave de API) | `http://localhost:8080/api/v1/ingest` |
| ClickHouse Play UI | `http://localhost:8123/play` |

## Envía tus primeros traces {#send-your-first-traces}

```bash
pip install -e sdk/python
export MEMTRACE_API_KEY=mtk_...   # Admin → experiment → API keys
make dev-data      # simulated agent sending traces through the ingest gateway
```

El dashboard se actualiza solo (cada 5 segundos por defecto). Para instrumentar tu propio agente, sigue el [inicio rápido de la librería](/es/library/quickstart).

## Comandos {#commands}

| Comando | Descripción |
|---|---|
| `make up` | Levanta todo |
| `make status` | Pods, volúmenes y jobs de migración |
| `make logs` | Logs del collector |
| `make migrate` | Vuelve a ejecutar las migraciones de la base de datos |
| `make dashboard` / `make api` | Reconstruye y redespliega solo el dashboard o solo la API |
| `make images` | Reconstruye las imágenes de la API y del dashboard y reinicia sus pods |
| `make down` | Para el clúster conservando los datos |
| `make reset` | Borra el clúster **y sus datos** |

## Configuración del inicio de sesión {#login-setup}

El inicio de sesión usa Google o Microsoft (OIDC). Las credenciales se leen de `k8s/secrets/identity-oauth.env` (no se sube al repositorio; consulta `k8s/secrets/README.md`). Los emails de invitación usan [Resend](https://resend.com/) (`RESEND_API_KEY`, `EMAIL_FROM`); sin ellos, la invitación se registra pero no se envía ningún email.
