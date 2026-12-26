# Despliega con GitLab

MemTrace puede iniciar con un botón el despliegue de un asistente cuyo código está en **gitlab.com**. Nunca construye ni despliega nada por sí mismo: arranca un pipeline de tu proyecto y registra cómo termina. Cómo funcionan el botón y la barrera de evaluación se explica en [Catálogo de asistentes](./assistants#an-assistant-s-card). No se admite GitLab autogestionado.

## 1. La clave del servidor (una vez) {#_1-the-server-key-once}

MemTrace guarda el token de acceso cifrado, así que la API necesita una clave de 32 bytes en base64 en `MEMTRACE_SECRETS_KEY`. En el clúster de `make up`:

```bash
kubectl -n memtrace create secret generic api-secrets-key \
  --from-literal=MEMTRACE_SECRETS_KEY="$(openssl rand -base64 32)"
kubectl -n memtrace rollout restart deployment/api
```

Con Helm, define `secrets.secretsKey`. Conserva la clave: si la cambias tendrás que volver a guardar todos los tokens.

GitLab también tiene que llegar a la API para informar de cómo terminó un pipeline. En tu portátil usa un túnel, como se explica en [la configuración de GitHub](./deploy-setup#_1-a-public-address-for-the-webhook).

## 2. El pipeline {#_2-the-pipeline}

Añade esto a `.gitlab-ci.yml` en las ramas desde las que despliegas. MemTrace envía tres variables:

```yaml
deploy:
  rules:
    - if: $CI_PIPELINE_SOURCE == "api"
  script:
    - git checkout "$SHA"          # the commit that passed the evaluation
    # build with GIT_SHA=$SHA and deploy to $ENVIRONMENT
```

Dos ajustes de gitlab.com pueden detener el pipeline antes de que empiece:

- Las **variables de pipeline** no están permitidas por defecto en los proyectos nuevos: en *Settings → CI/CD → Variables*, pon *Minimum role to use pipeline variables* en el rol del token (Maintainer).
- Las cuentas nuevas deben **verificar su identidad** antes de que se ejecute cualquier pipeline.

## 3. El token y el webhook {#_3-the-token-and-the-webhook}

1. Crea un token de acceso con el scope `api`. Es preferible un token de acceso de **proyecto** (Premium); uno personal funciona, pero alcanza todos tus proyectos. Ponle fecha de caducidad.
2. En MemTrace, edita el asistente: proveedor **GitLab** y la URL del proyecto. Guarda, vuelve a abrir la ventana, pega el token y **Save token** (requiere el permiso de gobernanza). Copia el secreto del webhook: se muestra una sola vez.
3. En cada entorno del asistente, define la rama o la etiqueta que se despliega.
4. En GitLab, *Settings → Webhooks*: la URL `https://<your MemTrace API>/api/v1/webhooks/gitlab/<experimentId>` (aparece en la misma ventana), ese secreto como *Secret token* y el disparador **Pipeline events**.

## Bloquea las merge requests que no pasan su evaluación {#block-merge-requests-that-fail-their-evaluation}

Activa **Check the evaluation of every commit**: MemTrace publica el estado de commit `memtrace/eval-gate` en el commit que evaluó, y GitLab lo muestra en la merge request. Informa del último commit de la rama en el job de evaluación (`MEMTRACE_GIT_SHA: $CI_COMMIT_SHA`).

## Si algo falla {#if-something-fails}

| Lo que ves | Por qué |
|---|---|
| "GitLab rejected the access token" | Caducó o se revocó: guarda uno nuevo |
| `Insufficient permissions to set pipeline variables` | Permite las variables de pipeline (paso 2) |
| `Identity verification is required in order to run CI jobs` | Verifica tu cuenta en gitlab.com |
| "The repository changed after the GitLab token was saved" | Guarda el token otra vez |
| Un despliegue se queda en *Deploying* | El webhook no llegó: revisa la URL, el secreto y los *Recent events* del webhook |
| GitLab recibe `401` | El secret token no es el que mostró MemTrace al guardar el token |
