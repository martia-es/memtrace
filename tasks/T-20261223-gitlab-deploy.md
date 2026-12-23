---
id: T-20261223-gitlab-deploy
status: done
phase: Fase 1.75 · Despliegue desde MemTrace (ADR-064, backlog R1)
review: human
files:
  - migrations/postgres/063_agent_ci_credentials.sql
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - k8s/50-api.yaml
  - k8s/secrets/
  - deploy/helm/memtrace/
  - deploy/compose/
  - Makefile
  - scripts/check-helm-parity.py
  - kustomization.yaml
  - .env.example
  - api/.env.example
  - examples/weather_assistant/
  - docs/adrs/governance/adr-064-ci-triggered-deployments-with-evaluation-gate.md
  - docs/adrs/README.md
  - docs/backlog.md
  - docs/roadmap.md
  - docs/security-pending.md
  - docs-site/
approved_by: Marta
approved_on: 2026-12-23
fingerprint: c1fc984e0f99
sessions: be97e4ae-853c-4a8b-b230-2046ee8caf68
accepted_by: Marta
accepted_on: 2026-12-23
---
# Desplegar desde MemTrace con GitLab

## Request
"¿como cubrimos GitLab y BitBucket?" — se acordó primero GitLab (Bitbucket después) y guardar los tokens cifrados por
agente ("si").

## Clarifications
- Q: ¿Basta con gitlab.com o también GitLab en servidor propio? | A: Solo gitlab.com | by: Marta
- Q: ¿Qué entra en la primera tarea? | A: GitLab: deploy y check | by: Marta
- Q: ¿Quién puede poner o cambiar el token del agente? | A: Quien gestiona gobierno (governance:manage) | by: Marta
- Q: ¿Cómo lo vas a validar? | A: Lo crearé, guíame | by: Marta
- Q: En gitlab.com gratuito no hay tokens por proyecto. ¿Aceptamos un token personal, cifrado? | A: Sí, con aviso | by: Marta
- Q: ¿Qué orden y dónde se guardan los tokens? | A: si (primero GitLab, luego Bitbucket; cifrados por agente) | by: Marta

## Target shape
En «Editar agente», con proveedor GitLab:
```
Source repository
  Provider        [ GitLab ▾ ]
  Repository URL  [ https://gitlab.com/acme/weather      ]
  Access token    [ ••••••••  configurado 23/12 ]  [Sustituir] [Borrar]
                  Mejor un token de proyecto; uno personal da acceso a todos tus proyectos. Scope: api.
  Webhook         https://<memtrace>/api/v1/webhooks/gitlab/<experimentId>
                  Secret: se muestra una sola vez al guardar el token  [Copiar]
  [x] Check de evaluación en los merge requests
```
Flujo: botón **Deploy** → rama a commit → gate de evaluación → `POST /projects/:id/pipeline` con variables `SHA`,
`ENVIRONMENT`, `DEPLOY_ID` → webhook de pipeline → estado en «Last deploy». El check se publica como estado del commit
`memtrace/eval-gate`.

API: `PUT` y `DELETE /experiments/{id}/assistant/ci-credential`; la ficha solo devuelve si hay token y desde cuándo.
Servidor: nueva variable `MEMTRACE_SECRETS_KEY` (32 bytes en base64), opcional; sin ella no se puede guardar el token.

## Decisions
- Solo gitlab.com, deploy y check; Bitbucket y GitLab propio, en otra tarea.
- Token por agente, cifrado; escribir y borrar exige `governance:manage`; nunca se devuelve. GitHub no cambia.
- Sirve token de proyecto o personal, con aviso en pantalla y en la guía.
- Sin degradados y con los componentes de `dashboard/src/ui/components/`.

## Acceptance criteria
- [x] Con un proyecto real de gitlab.com, Deploy lanza el pipeline con el SHA y el entorno, y el estado final aparece en MemTrace | evidence: memtrace-deploy-test, pipeline 3240865214, commit b570d16, `deploy_runs` succeeded; pipeline 3240871066 failed
- [x] El gate bloquea un commit sin evaluación aprobada, igual que con GitHub | evidence: commit 122c128 sin evaluar, veredicto `no_evaluation`; solo se desplegó con «Deploy anyway» y motivo (`gate_bypassed`)
- [x] El check `memtrace/eval-gate` aparece en el merge request | evidence: MR !1 de memtrace-deploy-test, commit 8e9930f, estado running y luego success; failed visto en b570d16 con una evaluación con errores
- [x] El token no sale en ninguna respuesta, log ni auditoría, y en Postgres está cifrado | evidence: 0 líneas con el token en los logs de la API; `token_sealed` empieza por `v1:`; auditoría `ci_credential.saved` con metadata vacía; tests de ci-credential-service
- [x] Sin `governance:manage` no se puede poner ni borrar el token; un webhook con secreto incorrecto se rechaza | evidence: PUT sin sesión 401 y webhook con secreto falso 401; el permiso `ASSISTANT_GOVERN` en la ruta está revisado en código, sin prueba con un usuario sin ese permiso
- [x] GitHub sigue funcionando como antes | evidence: tests de github-app-dispatcher, deploy-service y pr-gate en verde; no probado contra GitHub real
- [x] Tests, typecheck y build de `api/` y `dashboard/`, y `check-helm-parity.py`, en verde | evidence: api 1532 tests, dashboard 1213, typecheck y build correctos; paridad OK (96 objetos Kustomize)
- [x] `docs-site/` explica cómo configurar GitLab; ADR-064 y backlog actualizados | evidence: `docs-site/platform/deploy-gitlab.md`, ADR-064 «GitLab», R1; `check-md-links.py` OK

## Assumptions
- [x] Cifrado AES-256-GCM con la clave `MEMTRACE_SECRETS_KEY`, sin rotación automática por ahora | confirmed: Marta 2026-12-23
- [x] El secreto del webhook lo genera MemTrace, uno por agente, y la URL del webhook lleva el id del experimento | confirmed: Marta 2026-12-23
- [x] El resultado se enlaza por el id del pipeline (columna nueva en `deploy_runs`), no por el nombre | confirmed: Marta 2026-12-23
- [x] Con GitLab no se pide «deploy workflow»: el pipeline está en `.gitlab-ci.yml` | confirmed: Marta 2026-12-23
- [x] Añadir el campo del token al modal es un cambio pequeño de UI, sin propuesta previa en el canvas | confirmed: Marta 2026-12-23
- [x] La guía incluye un `.gitlab-ci.yml` de ejemplo; su paso de despliegue real lo pone cada equipo | confirmed: Marta 2026-12-23

- [x] El token queda ligado a la URL del repositorio: si alguien la cambia, hay que volver a guardar el token | confirmed: Marta 2026-12-23

## Next step
Probado con gitlab.com. Falta `/confirm` de las suposiciones y `/accept`; después, fusión a main. Revocar el token de
prueba, borrar `~/.gitlab-test-token` y cerrar el túnel.

## History
