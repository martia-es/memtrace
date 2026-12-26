# Configurar los despliegues desde MemTrace

MemTrace puede iniciar el despliegue de un asistente con un botón, pero nunca construye ni despliega nada por sí mismo: pide a **GitHub Actions** que ejecute el workflow de tu repositorio. Para eso, un administrador configura una **GitHub App** una sola vez. Esta página es esa configuración, paso a paso. Qué hace el botón y cómo funciona el gate de evaluación se explica en [Catálogo de asistentes](./assistants#an-assistant-s-card).

Necesitas: acceso de administrador a la cuenta de GitHub propietaria del repositorio, y acceso al servidor (o clúster) donde se ejecuta la API de MemTrace.

## 1. Una dirección pública para el webhook {#_1-a-public-address-for-the-webhook}

GitHub le dice a MemTrace cómo ha terminado un despliegue llamando a un webhook, así que la API debe ser accesible desde internet. En un servidor, es la propia dirección de tu API. **En tu portátil** (`make up`), la API solo vive en `localhost:3001`, así que necesitas un túnel. Con [ngrok](https://ngrok.com) (una cuenta gratuita te da un dominio fijo):

1. Instálalo y conecta tu cuenta: `brew install ngrok`, y después `ngrok config add-authtoken <your authtoken>` (el authtoken está en el panel de ngrok, *Your Authtoken*).
2. Reserva tu dominio en el panel, en *Domains* (algo como `your-name.ngrok-free.dev`).
3. Arranca el túnel: `ngrok http --url=your-name.ngrok-free.dev 3001`, con tu propio dominio fijo de ngrok. La URL del webhook es `https://your-name.ngrok-free.dev/api/v1/webhooks/github`. Déjalo en ejecución.

Tu **URL de webhook** es la dirección más la ruta:

```
https://your-name.ngrok-free.dev/api/v1/webhooks/github
```

Sin la ruta, GitHub llamaría a la raíz del dominio y no respondería nada.

## 2. Crear la GitHub App {#_2-create-the-github-app}

GitHub → *Settings* → *Developer settings* → *GitHub Apps* → *New GitHub App*.

| Campo | Valor |
|---|---|
| Homepage URL | Cualquier URL, por ejemplo tu repositorio. Solo informativa |
| Callback URL, Setup URL | **Vacías.** MemTrace no usa la App para iniciar la sesión de usuarios. Deja sin marcar *Request user authorization (OAuth) during installation* y *Expire user authorization tokens* |
| Webhook → Active | Marcado |
| Webhook URL | La del paso 1 |
| Webhook secret | Una contraseña que te inventes: `openssl rand -hex 32`. **Guárdala**, la necesitas otra vez en el paso 4 |
| Where can it be installed | *Only on this account* |

**Permisos de repositorio** (todo lo demás, *No access*):

| Permiso | Nivel | Se usa para |
|---|---|---|
| Contents | Read-only | Encontrar el commit al que apunta una rama |
| Actions | Read and write | Iniciar tu workflow y recibir su resultado |
| Checks | Read and write | Solo para [bloquear pull requests](#block-pull-requests-that-fail-their-evaluation) (opcional) |
| Metadata | Read-only | Obligatorio; GitHub lo añade |

**Subscribe to events:** solo **Workflow run**.

Después, en la página de la App:

1. Copia el **App ID** (un número en la parte superior).
2. En *Private keys*, pulsa **Generate a private key**. Se descarga un archivo `.pem`.
3. Abre *Install App* e instálala en tu cuenta, eligiendo **Only select repositories** y el repositorio de tu asistente.

::: warning Si cambias los permisos más adelante
GitHub no los aplica a una instalación existente hasta que su propietario los acepta: abre *Settings → Applications → Installed GitHub Apps → your App* y acepta la actualización. Hasta entonces, iniciar un workflow responde `403`.
:::

## 3. Dar las credenciales a MemTrace {#_3-give-memtrace-the-credentials}

Las credenciales viven en el entorno del servidor, nunca en la base de datos ni en el navegador. Los mismos tres valores se usan en todos los casos:

| Variable | Valor |
|---|---|
| `GITHUB_APP_ID` | El App ID |
| `GITHUB_APP_PRIVATE_KEY` | El contenido del archivo `.pem` (se aceptan `\n` literales) |
| `GITHUB_WEBHOOK_SECRET` | El secreto del webhook del paso 2 (**la misma cadena**) |

En el clúster de Kubernetes de `make up`, crea un Secret a mano (no se genera desde el repositorio, porque la clave no debe subirse a git) y reinicia la API:

```bash
kubectl -n memtrace create secret generic github-app-credentials \
  --from-literal=GITHUB_APP_ID=123456 \
  --from-file=GITHUB_APP_PRIVATE_KEY=./your-app.private-key.pem \
  --from-literal=GITHUB_WEBHOOK_SECRET=<the webhook secret>

kubectl -n memtrace rollout restart deployment/api
```

El reinicio sustituye el pod de la API, así que vuelve a abrir después el port-forward (`make forward`, o `kubectl port-forward svc/api 3001:3001 -n memtrace`). Sin el Secret, todo lo demás sigue funcionando y el botón **Deploy** responde que no está configurado.

Si te equivocas al escribirlo, ejecuta `kubectl -n memtrace delete secret github-app-credentials` y vuelve a crearlo. Fuera de Kubernetes, pon las tres variables en el entorno de la API (`api/.env`).

## 4. Preparar tu repositorio {#_4-make-your-repository-ready}

Tu workflow debe aceptar tres inputs y nombrar su run con el último, para que MemTrace pueda relacionar el resultado de GitHub con el despliegue (el ejemplo está en [Catálogo de asistentes](./assistants#an-assistant-s-card)). El archivo del workflow tiene que existir en la rama desde la que MemTrace lo inicia. Para etiquetar cada trace con su commit, añade las dos líneas de [Versión del código en cada trace](../library/configuration#code-version-on-every-trace).

Por último, en el dashboard, edita el asistente: **Source repository** (GitHub, la URL del repositorio y el nombre del archivo del workflow) y, en cada entorno, la **rama o etiqueta que se despliega**. El botón **Deploy** aparece en los entornos que tienen las tres cosas, para las personas con el permiso `deploy:run` (el rol técnico) o el permiso de gobierno.

## Bloquear los pull requests que no pasan su evaluación {#block-pull-requests-that-fail-their-evaluation}

El gate que protege **Deploy** también puede proteger el merge. Con él activado, MemTrace publica un check llamado `memtrace/eval-gate` en el commit que evaluó: *in progress* mientras el run sube los resultados, y después verde si todos los evaluadores alcanzan su objetivo (la misma regla que el gate de despliegue) o rojo, con los evaluadores que se quedaron cortos. Si haces ese check **obligatorio**, GitHub no permitirá fusionar un pull request mientras esté en rojo o no exista.

1. Da a la App el permiso **Checks: Read and write** y acepta la actualización en la instalación (consulta el aviso de arriba).
2. Edita el asistente y activa **Check the evaluation of every commit** en *Source repository*.
3. En tu repositorio: *Settings → Branches → Branch protection rule → Require status checks to pass* y añade `memtrace/eval-gate`.
4. Haz que la evaluación del pull request informe de **el último commit del pull request**. En los eventos `pull_request`, `GITHUB_SHA` es un commit de merge desechable, no aquel sobre el que se muestra el check, así que define <code v-pre>MEMTRACE_GIT_SHA: ${{ github.event.pull_request.head.sha || github.sha }}</code> en el paso que ejecuta la evaluación.

Cosas que debes saber:

- El check aparece cuando empieza una evaluación de ese commit. Un pull request cuyo workflow nunca se ejecuta (por ejemplo, por un filtro `paths:`) no tiene check, y GitHub lo esperará para siempre: haz que el workflow de evaluación se ejecute en todos los pull requests, o no marques el check como obligatorio.
- Las evaluaciones hechas con cambios sin commit, o sin commit, no publican nada.
- Si el agente pide varios runs por commit, el check sigue en rojo hasta que pasen suficientes.
- La publicación se hace con el mejor esfuerzo posible: si no se puede acceder a GitHub, la subida de la evaluación tiene éxito igualmente y el siguiente run vuelve a publicar.
- Esta página trata de GitHub; para gitlab.com consulta [Desplegar con GitLab](./deploy-gitlab).

## Comprobar que funciona {#check-that-it-works}

- **Túnel y API:** `curl https://your-name.ngrok-free.dev/api/v1/health/ready` responde `200`.
- **Webhook vivo:** un POST sin firma a la URL del webhook responde `401 Invalid signature`. Es la respuesta esperada: la ruta existe y rechaza lo que GitHub no ha firmado.
- **Entregas:** en la App, *Advanced → Recent Deliveries* lista lo que envió GitHub y lo que respondió MemTrace. Una entrega fallida se puede reenviar con *Redeliver*.
- **Credenciales:** si **Deploy** responde `503`, faltan las tres variables en la API; si responde que la App no está instalada, instálala en el repositorio (paso 2); un `403` al iniciar el workflow significa que aún no se han aceptado los permisos nuevos.

## Solución de problemas {#troubleshooting}

| Qué ves | Por qué |
|---|---|
| Un despliegue se queda en *Deploying* | El webhook no llegó. Comprueba que el túnel está en ejecución, que la URL del webhook termina en `/api/v1/webhooks/github`, que la App está suscrita a *Workflow run* y que *Recent Deliveries* no tiene fallos |
| *Recent Deliveries* muestra `401` | El secreto del webhook de la App y el del servidor no son la misma cadena |
| *Recent Deliveries* muestra `404` o el túnel dice *endpoint offline* | La API que se ejecuta en el clúster es anterior a esta función (reconstrúyela con `make api`) o el túnel está parado |
| El dominio de ngrok cambia | No estás usando un dominio reservado. Reserva uno, o actualiza la Webhook URL de la App cada vez |
| El workflow arranca pero MemTrace dice *Failed* | Ha fallado el propio workflow; el enlace del despliegue abre su run en GitHub |

## Probar el gate sin un LLM {#try-the-gate-without-an-llm}

Para ver el gate de evaluación ponerse en verde sin gastar cuota de modelo, define la variable de repositorio `EVAL_MOCK` como `true` (*Settings → Secrets and variables → Actions → Variables*). El workflow de evaluación ejecuta entonces el asistente de referencia en modo simulado: responde lo que espera el dataset, así que todos los evaluadores pasan, y no necesita `GOOGLE_API_KEY`. El run se sube con el commit como cualquier otro. Ejecútalo desde la pestaña *Actions* con **Run workflow** (usa la punta de la rama que elijas), y elimina la variable cuando quieras volver a las evaluaciones reales.
