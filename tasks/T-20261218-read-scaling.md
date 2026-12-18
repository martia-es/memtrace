---
id: T-20261218-read-scaling
status: done
phase: Scalability (phase 1)
depends_on: T-20261213-overview-totals, T-20261213-api-query-limit
review: human
files:
  - api/src/application/
  - api/src/adapters/outbound/redis/
  - api/src/adapters/inbound/http/
  - api/src/app/api/v1/
  - api/src/dependency-container.ts
  - api/package.json
  - api/package-lock.json
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - k8s/
  - deploy/helm/
  - load-testing/
  - docs/adrs/storage/
  - docs/adrs/README.md
  - docs/ui-conventions.md
  - docs/backlog.md
  - docs-site/
  - tasks/T-20261218-read-scaling.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 19dbc11f57e1
sessions: 50d3a7f9-6147-4bf4-9550-1431b4c45e3d
accepted_by: Marta
accepted_on: 2026-12-18
---
# Read scaling: shared KPI cache, single-flight and SSE live feed

## Request
"Esto no escala, imagina que tenemos a 100 usuarios de una empresa mediana entrando a la vez para consultar KPIs, para
trabajar con el agente y ver cómo está funcionando con las trazas." Marta pidió una tarea para: (1) caché compartida de
KPIs, (2) unir peticiones idénticas en vuelo, (3) SSE para el feed de trazas y conversaciones, con el selector de
intervalo 5/10/30 s sustituido por un interruptor Live/Pausado.

## Clarifications
- Q: ¿De dónde sale el aviso de «hay datos nuevos» para el SSE? | A: La API consulta ClickHouse (una consulta ligera cada 2 s por proyecto con alguien conectado), sin que el ingest avise | by: Marta
- Q: ¿Una tarea o varias? | A: Una tarea, dos fases (A: caché + single-flight; B: SSE + selector Live/Pausado tras aprobar la propuesta de UI) | by: Marta
- Q: ¿Dónde vive la caché compartida? | A: Redis desde el principio (no en memoria de cada copia) | by: Marta
- Q: ¿TTL de la caché? | A: Según el rango: 1 h 5 s; 24 h 15 s; 7 d y 30 d 60 s; invalidación al llegar datos nuevos al proyecto | by: Marta
- Q: ¿Cómo se despliega Redis? | A: Pod simple sin persistencia en k8s/ (kind) y en Helm `redis.enabled` o `externalRedis.url` | by: Marta
- Q: Si Redis se cae, ¿qué hace la API? | A: Sigue funcionando sin caché, calcula contra ClickHouse y lo avisa en las métricas | by: Marta
- Q: ¿Objetivo de carga? | A: p95 < 500 ms con 100 usuarios y 0 % de errores, mismos datos (1M trazas) y escenario k6 que la prueba de referencia (p95 4718 ms con tope 3) | by: Marta
- Q: ¿Frescura en Live? | A: Hasta 5 s: feed casi inmediato (aviso cada 1-2 s); KPIs y gráficas como mucho una recarga cada 5 s | by: Marta
- Q: Marta usa su clúster kind a diario: ¿dónde medimos con k6? | A: Stack aparte en contenedores con ~250k trazas (ClickHouse con tope de 1,5 GB, Redis y Postgres propios; la API de esta rama en el Mac en otro puerto), sin tocar su clúster; vale para la mejora relativa, no para comparar la cifra absoluta con la de 1M trazas | by: Marta
- Q: Conventions, public contract, dependencies, risks | A: not asked: decided as recorded assumptions (see Assumptions); the UI change is gated by the proposal in the artifact and the person's `/approve` | by: Claude

## Target shape
Lectura, antes y después (100 usuarios):

```
ANTES   Dashboard ──(polling 5 s ×100)──> API ──(consulta idéntica ×100)──> ClickHouse   p95 4718 ms

DESPUÉS Dashboard ──SSE (aviso)──> API ──┬─ single-flight (por copia)
                                         ├─ Redis: caché por proyecto+consulta+rango+versión
                                         └─ ClickHouse (una vez por TTL)
        API (poller, cada 2 s por proyecto con clientes) ──> ClickHouse (¿hay spans más nuevos?)
        si hay: sube `ver:{proyecto}` en Redis -> las cachés de todas las copias dejan de valer
```

Ficheros (nombres orientativos):
```
api/src/application/ports/query-cache.ts        interfaz QueryCache (get/set/versión)
api/src/application/cached-trace-query.ts       caché + single-flight delante de TraceQueryService
api/src/application/live-feed-service.ts        poller por proyecto + difusión a clientes SSE
api/src/adapters/outbound/redis/redis-query-cache.ts   implementación (fail-open)
api/src/app/api/v1/experiments/[experimentId]/live/route.ts   GET text/event-stream
k8s/46-redis.yaml, deploy/helm/memtrace/templates/46-redis.yaml (+ values: redis.enabled / externalRedis.url)
dashboard/src/ui/composables/useLiveRefresh.ts  EventSource + respaldo de polling 30 s
dashboard/src/ui/components/LiveControl.vue     interruptor Live/Pausado + «Refresh now» + «Updated hace X s»
docs/adrs/storage/adr-1xx-redis-shared-read-cache.md
```

UI (fase B, solo tras aprobar la propuesta): el menú 0/5/10/30 s desaparece; queda `● Live` / `Paused`, «Refresh now» y
«Updated 17 s ago». Mock completo en el artifact de propuestas antes de tocar el dashboard.

## Decisions
- Fuente del aviso: la API consulta ClickHouse; sin Redis pub/sub ni aviso desde el ingest (aviso solo cuando el dato ya está guardado). Cada copia de la API hace su propio sondeo; la versión compartida en Redis invalida las cachés de todas. → clarification 1.
- Una tarea, dos fases; la fase A se valida y mide sin depender de la UI. → clarification 2.
- Caché en Redis detrás de una interfaz en `src/application/ports/` (la API no conoce Redis fuera del adaptador). → clarification 3 y reglas de arquitectura del proyecto.
- La clave de caché incluye siempre el `TenantScope` (proyecto/experimento) construido desde el experimento, nunca desde la petición, para no mezclar organizaciones (ADR-088). → assumption.
- Redis falla en abierto: errores o caídas = se calcula sin caché y se cuenta en métricas. → clarification 6.
- TTL por rango (5/15/60 s) más invalidación por versión del proyecto. → clarification 4.
- Single-flight por copia de la API (en memoria), no distribuido. → assumption.
- Se escribe un ADR nuevo en `docs/adrs/storage/` (almacén nuevo, afecta a API, k8s y Helm, hay alternativas) y se actualiza `docs/adrs/README.md`. El roadmap descarta Redis Stack para Mem; aquí es Redis simple solo como caché desechable, nunca fuente de verdad. → CLAUDE.md del proyecto.
- El SSE manda solo un aviso (`{projectId, at}`), no datos; el dashboard recarga lo que ya pide. → conversación previa.

## Acceptance criteria
- [x] `npm run typecheck` y `npm test` pasan en `api/` y `dashboard/` | evidence: api: typecheck OK, 1452 tests; dashboard: `vue-tsc` OK, 1153 tests
- [x] Caché: dos peticiones idénticas dentro del TTL lanzan una sola consulta a ClickHouse; con Redis caído la respuesta es la misma y se cuenta el fallo | evidence: `read-cache.test.ts` (caché, rango en vivo redondeado, Redis caído sin romper, error no cacheado)
- [x] Single-flight: 20 peticiones simultáneas idénticas lanzan una sola consulta | evidence: `read-cache.test.ts`: 20 peticiones simultáneas = 1 consulta, 19 `joined`
- [x] Aislamiento: la caché de un experimento no se sirve a otro (test) | evidence: `read-cache.test.ts`: otro experimento y otros filtros no comparten resultado
- [x] SSE: una traza nueva produce un aviso al cliente en ≤ 2 s y el feed la muestra; con un tope de 1 aviso cada 1-2 s por proyecto | evidence: de extremo a extremo con API real (`next start`), ClickHouse y Redis en contenedores: `curl -N .../experiments/<id>/live` con la cookie de sesión recibió `data: {"at":…}` 2 s después de insertar un span; `live-feed-service.test.ts` (una consulta por experimento aunque escuchen 100, baja al irse el último, 503 con demasiadas conexiones); en el dashboard, como mucho una recarga cada 5 s (2 s la lista de conversaciones) en `live-refresh.test.ts`. La parte «el feed la muestra» no se vio en un navegador real: la valida Marta con el plan de pruebas.
- [x] Sin SSE (bloqueado o caído) el dashboard vuelve al polling de 30 s | evidence: `live-refresh.test.ts` («falls back to polling every 30 s…»: al caer la conexión consulta a los 30 s y deja de hacerlo al volver); nginx del dashboard con ruta propia sin búfer para `/live` (`dashboard/nginx/default.conf.template`)
- [x] UI: interruptor Live/Pausado, «Refresh now» y «Updated …» sustituyen al selector 5/10/30 s, conforme a la propuesta aprobada | evidence: `LiveControl.vue` con Live / Paused / Live · slow y el menú de la propuesta (artifact aprobado por Marta); tests de dashboard OK. Sin comprobar en un navegador: lo valida Marta.
- [x] Carga: en un stack aislado (contenedores, ~250k trazas, API de esta rama), 100 usuarios con el escenario de `load-testing/read_load.js`, antes (sin caché) y después (con caché) con los mismos datos: p95 < 500 ms y 0 % de errores con caché, y la mejora relativa anotada en `load-testing/READ-RESULTS.md` (no es comparable con los 4718 ms de 1M trazas) | evidence: con 100.000 trazas, no ~250k (con más, el ClickHouse de prueba se quedó sin memoria al cargar): 100 usuarios, sin caché p95 908 ms, con caché p95 122 ms, 0 % de errores en ambos; en `load-testing/READ-RESULTS.md`. Con el feed SSE activo no se midió la carga.
- [x] `k8s/` y `deploy/helm/` coinciden | evidence: `python3 scripts/check-helm-parity.py` -> OK (96 objetos de Kustomize, 94 del chart)
- [x] ADR de Redis escrito, tabla de `docs/adrs/README.md` y `docs-site/` actualizados; enlaces válidos | evidence: ADR-109, `operations.md` y `dashboard.md`; `python3 scripts/check-md-links.py` solo marca un enlace roto que ya estaba en el ADR-108 (`../identity/adr-052-permission-based-roles.md`), no tocado aquí

## Assumptions
- [x] La sesión del dashboard viaja en cookie (`requireUser`), así que `EventSource` (que no envía cabeceras) autentica igual que el resto de endpoints; si no fuera así, se para y se pregunta. | confirmed: Marta 2026-12-18
- [x] Single-flight solo por copia de la API (no un bloqueo distribuido en Redis): con N copias, ClickHouse calcula como mucho N veces por TTL. | confirmed: Marta 2026-12-18
- [x] Cliente Redis: `ioredis` en `api/package.json`; nombre y número del ADR se eligen al escribirlo. | confirmed: Marta 2026-12-18
- [x] Redis sin persistencia ni contraseña en `kind` (solo desarrollo); en Helm la URL (con contraseña) sale de un secret, como las bases de datos. | confirmed: Marta 2026-12-18
- [x] El sondeo de novedad usa `max(Timestamp)` por proyecto sobre la tabla de spans, acotado a la última hora para no leer más de la cuenta. | confirmed: Marta 2026-12-18
- [x] Tope de conexiones SSE por copia de la API y latido cada 15 s para mantener viva la conexión; valores concretos al implementar. | confirmed: Marta 2026-12-18
- [x] En Helm el Redis externo se indica con `redis.external.host` (puerto 6379, sin contraseña), no con `externalRedis.url` como se dijo en la conversación: es el mismo patrón que `postgres.external.host` y evita un secreto nuevo. | confirmed: Marta 2026-12-18
- [x] Los fallos de Redis se registran en el log (como mucho 1 aviso por minuto), no en métricas: la API no tiene endpoint de métricas hoy; añadirlo queda fuera. | confirmed: Marta 2026-12-18
- [x] Sin `REDIS_URL` la API usa una caché en memoria de la copia (desarrollo y tests); k8s/ y Helm siempre lo fijan. | confirmed: Marta 2026-12-18
- [x] La caché cubre overview, errores, tipos de paso, lista de trazas y lista de conversaciones; el resto de lecturas siguen sin caché. | confirmed: Marta 2026-12-18
- [x] El Overview no recarga en Live más de una vez cada 5 s aunque lleguen avisos más seguidos. | confirmed: Marta 2026-12-18
- [x] La preferencia nueva se guarda en `memtrace.live` (Live por defecto); la antigua `memtrace.refresh` (0/5/10/30) se ignora: quien tenía «Off» verá Live una vez. | confirmed: Marta 2026-12-18
- [x] En Conversations la lista se recarga como mucho cada 2 s y las cifras de arriba cada 5 s. | confirmed: Marta 2026-12-18
- [x] Se añade `READ_CACHE=off` a la API para medir «antes» en las pruebas de carga; no se documenta en docs-site porque no es para usuarios. | confirmed: Marta 2026-12-18
- [x] Se añade en el nginx del dashboard una ruta `/api/v1/experiments/<id>/live` sin búfer y con espera de 1 h; un ingress propio delante tendría que hacer lo mismo (está en `operations.md`). | confirmed: Marta 2026-12-18
- [x] La prueba de carga usa 100.000 trazas y ClickHouse con 2,1 GiB, no 250.000: con más, se quedaba sin memoria al cargar. `isolated_read_bench.py` queda en `load-testing/`. | confirmed: Marta 2026-12-18
- [x] Tope de 500 conexiones SSE por copia de la API y respuesta 503 con `Retry-After` al pasarse. | confirmed: Marta 2026-12-18

## Next step
Fases A y B construidas en la rama `feat/read-scaling`. Marta valida con el plan de pruebas (clúster local: `make up`, `make api`, `make dashboard`, mirar Overview y Conversations con el botón Live), `/confirm` y `/accept`; después fusión a main. No hecho: probar el dashboard en un navegador real, medir la carga con el SSE activo, y la caché en el clúster local de Marta (nunca se desplegó ahí).

## History
- 2026-12-18 · definición reabierta: la medición se hace en un stack aislado con ~250k trazas para no tocar el clúster de Marta.
- 2026-12-18 · fase B construida: SSE (`LiveFeedService`, `/experiments/<id>/live`), botón Live/Paused en el dashboard, ruta nginx sin búfer, docs. Aviso medido de extremo a extremo en 2 s.
- 2026-12-18 · medición en stack aislado (100k trazas): p95 908 -> 122 ms con 100 usuarios.
- 2026-12-18 · fase A construida: puerto `QueryCache`, `ReadCache` (single-flight), Redis/in-memory, Redis en k8s y Helm, ADR-109, docs-site. Sin medir aún.
- 2026-12-18 · definición creada en la rama `feat/read-scaling` (worktree `.worktrees/read-scaling`).
