# MemTrace Roadmap

## Visión General

MemTrace es una plataforma integrada de observabilidad y aprendizaje para agentes de IA. El proyecto se divide en dos pilares complementarios:

- **Trace**: Recopilar, almacenar y analizar trazas de ejecución de agentes de IA
- **Mem**: Extraer conocimiento de las trazas para mejorar iterativamente el comportamiento de los agentes

El stack corre en Kubernetes local (kind/k3d, ver ADR-002 y ADR-006), permitiendo un ciclo de desarrollo rápido sin dependencias de servicios cloud.

---

## Fase 1: Trace - Plataforma de Trazabilidad

**Objetivo**: Implementar una herramienta de observabilidad tipo LangSmith que permita recopilar y analizar trazas de agentes de IA en tiempo real, corriendo en local sobre Kubernetes (kind).

### 1. Piezas necesarias

Antes de elegir tecnología, esto es lo que el sistema necesita resolver, pieza por pieza. Cada pieza se describe por su responsabilidad, no por su implementación — la implementación se decide más abajo y es intercambiable.

| # | Pieza | Problema que resuelve | Qué NO hace |
|---|---|---|---|
| 1 | **Instrumentación** | Generar el dato de traza dentro del proceso del agente (qué llamada a LLM se hizo, qué herramienta se ejecutó, cuánto tardó, si falló) y entregarlo hacia afuera en un formato estándar | No decide dónde se guarda ni cómo se consulta el dato |
| 2 | **Ingestión** | Recibir el flujo de trazas que llega desde (potencialmente) muchos agentes a la vez, agruparlo de forma eficiente y escribirlo en el almacén | No expone datos a nadie fuera del sistema; no aplica lógica de negocio |
| 3 | **Almacén analítico** | Guardar grandes volúmenes de trazas y responder consultas agregadas (latencias, tasas de error, filtros) muy rápido | No decide qué mostrar ni cómo se presenta |
| 4 | **API de consulta** | Ser el único punto de acceso al almacén: traduce peticiones del dashboard en consultas, agrega datos, reconstruye estructuras (como el árbol de ejecución de una traza) | No recibe trazas nuevas; no tiene lógica de presentación |
| 5 | **Interfaz visual** | Mostrar las trazas de forma navegable a una persona: listados, timelines, detalle de una ejecución, métricas de rendimiento | No accede a datos directamente — todo lo que muestra viene de la pieza 4 |

Esta tabla es el contrato del sistema. Cualquiera de las 5 piezas se puede reconstruir con otra tecnología sin tocar las demás, siempre que mantenga su responsabilidad y su forma de comunicarse con la vecina (ver siguiente sección).

### 2. Arquitectura decidida

Las 5 piezas se conectan en una única dirección de flujo de escritura y una única dirección de flujo de lectura, sin atajos:

```
FLUJO DE ESCRITURA (una traza nueva)
┌────────────────┐   OTLP      ┌──────────────┐   lote      ┌──────────────┐
│ 1. Instrumen-  │ ──────────► │ 2. Ingestión │ ───────────► │ 3. Almacén   │
│    tación      │  (estándar) │              │  (batch)     │   analítico  │
└────────────────┘             └──────────────┘             └──────┬───────┘
                                                                     │
FLUJO DE LECTURA (alguien abre el dashboard)                        │ consulta
┌────────────────┐   HTTP/JSON  ┌──────────────┐  ◄──────────────────┘
│ 5. Interfaz    │ ◄──────────► │ 4. API de    │
│    visual      │  (contrato)  │    consulta  │
└────────────────┘              └──────────────┘
```

**Reglas de la arquitectura** (no negociables, son las que mantienen el sistema desacoplado):

- **La pieza 1 nunca conoce a la pieza 3.** Habla exclusivamente por OTLP (el protocolo estándar de OpenTelemetry), no por un cliente específico de ninguna base de datos. Esto significa que el código del agente no cambia si mañana cambiamos de almacén.
- **La pieza 5 nunca conoce a la pieza 3.** Solo habla con la API de consulta (pieza 4) por HTTP/JSON. El dashboard no sabe si detrás hay ClickHouse, Postgres o un fichero — solo conoce el contrato de la API.
- **Escritura y lectura son procesos separados** (piezas 2 y 4 son servicios distintos, no el mismo proceso). Tienen perfiles de carga distintos: la ingestión es continua y en background, la consulta es puntual y a demanda del usuario. Si comparten proceso, un pico de una degrada a la otra.
- **La pieza 4 encapsula el conocimiento del esquema de almacenamiento.** Toda lógica específica del almacén (SQL, forma de reconstruir jerarquías, particionado) vive detrás de esta pieza. Si cambia el almacén, se reescribe la pieza 4 por dentro, pero su contrato hacia la pieza 5 no cambia.

Este es el principio general de desacoplo de infraestructura: **cada pieza expone un contrato estable hacia su vecina (OTLP, HTTP/JSON) y esconde su tecnología interna**. Cambiar la tecnología de una pieza es un cambio interno, no un cambio de contrato.

### 3. Tecnología elegida

La tecnología es el detalle de implementación de cada pieza — intercambiable siempre que se respete el contrato de la sección 2.

| Pieza | Tecnología | Por qué |
|---|---|---|
| 1. Instrumentación | OpenTelemetry SDK (Python/TypeScript, según el lenguaje del agente) | Es el estándar de facto para trazas de aplicaciones; exporta por OTLP, que es el contrato que necesitamos |
| 2. Ingestión | OpenTelemetry Collector (distribución `otelcol-contrib`) | Ya resuelve batching, reintentos, cola local persistente y escritura en ClickHouse sin programar un servicio de ingesta a mano |
| 3. Almacén analítico | ClickHouse | Base de datos columnar pensada para agregaciones rápidas sobre grandes volúmenes — ideal para "dame el P95 de latencia de las últimas 10.000 trazas" |
| 4. API de consulta | Next.js (App Router) + TypeScript | Sirve como backend-for-frontend: única capa con acceso al almacén, expone un contrato HTTP/JSON estable al dashboard |
| 5. Interfaz visual | Vite + Quasar Framework + ECharts/Recharts/D3.js | Dashboard SPA, consume solo la API de consulta |

**Cómo se traduce el desacoplo a código**: dentro de la pieza 4 (API de consulta), el acceso a ClickHouse debe quedar detrás de una interfaz propia (p. ej. un módulo `TraceRepository` con métodos como `listTraces()`, `getTraceById()`), nunca con SQL disperso por los endpoints. Así, cambiar de ClickHouse a otro almacén columnar el día de mañana implica escribir una nueva implementación de esa interfaz, no reescribir la API.

### Atributos de las trazas: usar convenciones estándar

Los atributos que la pieza 1 adjunta a cada span (modelo usado, tokens, prompt, completion) deben seguir las [Semantic Conventions for Generative AI](https://opentelemetry.io/docs/specs/semconv/gen-ai/) de OpenTelemetry (prefijo `gen_ai.*`) en vez de inventar nombres propios. Esto evita incompatibilidades futuras con otras herramientas del ecosistema OTel y facilita integrar librerías de terceros que ya emiten estos atributos.

### Instrumentación manual: árboles de pasos custom sobre las Gen AI Conventions

Además de la instrumentación automática (Gen AI Conventions para llamadas a LLM), cada agente puede instrumentar manualmente cualquier paso interno que no sea una llamada a un modelo (reglas, regex, clasificadores clásicos, validaciones...) como un span propio, anidado bajo el nodo que lo contiene (p. ej. los distintos pasos de un guardrail de entrada en un grafo de LangGraph). Estos spans custom viajan por el mismo pipeline OTLP → ClickHouse sin tratamiento especial, y se consultan y visualizan igual que cualquier otro span. Ver [ADR-026](adrs/README.md#retired-adrs) y la guía de [Tracing steps](../docs-site/library/tracing.md).

### Métricas custom sobre spans definidos por el usuario

Como los pasos custom son spans normales (mismo almacén, mismo `memtrace.step_type` libre en `SpanAttributes`), el usuario puede construir sus propias gráficas en la pantalla de Metrics sobre ellos — p. ej. "cuántas veces saltó el guardrail de entrada" — sin que MemTrace conozca de antemano qué pasos custom existen. Implementado como un *query builder* declarativo (tipo de span + métrica agregada + filtros + agrupación opcional por un atributo, todo elegido mediante selectores alimentados por endpoints de descubrimiento — nunca SQL libre del usuario), con las definiciones de gráfico guardadas en PostgreSQL (no en ClickHouse). Ver [ADR-027](adrs/README.md#retired-adrs) y su ampliación, [ADR-030](adrs/README.md#retired-adrs).

### Informes guardados: varias custom charts en un grid, compartidos por experimento

Un usuario puede agrupar varias gráficas custom ya guardadas en un **informe** con nombre propio y layout de grid libre (arrastrar/redimensionar), que aparece como su propia pestaña en Metrics — visible para cualquiera con acceso al experimento, igual que una gráfica guardada hoy. El informe solo referencia las gráficas (no las duplica): las gráficas se crean y se borran desde el propio informe (ya no hay pantalla Charts) y borrar una la quita de todos los informes que la usan. Incluye envío por email de una instantánea en texto (una tabla de valores por gráfico, recalculada al enviar) — sin PDF ni imagen renderizada, eso queda explícitamente para una futura ADR si se prioriza. Ver [ADR-035](adrs/README.md#retired-adrs).

### Deliverables Fase 1

- [x] Librería OpenTelemetry (SDK) para agentes — solo exporta OTLP, sin conocimiento del almacén
- [x] SDK en varios lenguajes y frameworks — [ADR-095](adrs/sdk/adr-095-multi-language-sdk-contract.md): contrato único con Python como referencia y escenarios de conformidad compartidos (`sdk/conformance/`); SDK TypeScript (`@memtrace-ai/sdk`) con paridad (trazas, feedback, prompts, evaluación, PII con un servicio Presidio), integraciones LangGraph, OpenAI Agents SDK (Python y JS) y LangChain.js. Publicado en npm como `@memtrace-ai/sdk` (workflow `sdk-typescript-publish.yml`, tag `sdk-ts-vX.Y.Z`)
- [x] Instrumentación manual componible: árboles de spans custom (no-LLM) anidados bajo cualquier paso, sin cambios de esquema en el almacén — ver ADR-026
- [x] Métricas custom en el dashboard sobre spans definidos por el usuario (query builder declarativo) — ver ADR-027/030
- [x] Informes guardados: grid de varias custom charts por experimento, compartido y enviable por email (sin PDF) — ver ADR-035
- [x] Custom charts para perfiles de negocio: plantillas "empieza por una pregunta", nombres de negocio en vez de `step_type`/atributos crudos, flujo en 3 pasos con vista previa en vivo y tipo de gráfica/nombre sugeridos — ver [ADR-057](ui-conventions.md)
- [x] Resumen de errores en lenguaje de negocio en el Overview: reglas deterministas (sin IA) que agrupan los spans fallidos por causa, con impacto y tendencia — ver [ADR-066](adrs/README.md#retired-adrs)
- [x] Catálogo de datos editable en servidor para Custom charts, sin depender de etiquetas en el SDK — [ADR-078](adrs/ui/adr-078-editable-chart-catalog.md), en tres fases: **1. nombres editables (hecho)**: tabla de ediciones por experimento (lo descubierto sigue siendo en vivo desde ClickHouse), cascada nombre editado → diccionario → humanizado, botón «Rename things» y permiso `catalog:manage` (`technical` y `business`; migración 039); **2. clasificación automática (hecha)**: estadísticas en ClickHouse (valores distintos, % numérico, longitud, forma de id) y reglas deterministas sin IA (`classifyAttribute`) que dejan categorías y medidas en los selectores y ocultan ids, texto libre y detalles técnicos, con «Automatic / Always show / Always hide» por atributo en el editor; **3. métricas numéricas sobre atributos (hecha)**: total, media, mínimo y máximo de un atributo numérico (`metricAttribute`), con la misma regla de ADR-027 (enum cerrado, atributo como parámetro ligado, solo cuentan los valores numéricos finitos), retrocompatible con las gráficas guardadas. De paso se corrige el resumen del email de informes, que sumaba tasas y medias **4. descubribilidad (hecha)**: el botón pasa a «Customize names» (visible, con icono), cada paso se renombra en el sitio con un lápiz y hay una página **Overview › Data catalog** con la misma tabla y buscador, solo lectura sin `catalog:manage` — [ADR-079](ui-conventions.md)
- [x] Configuración del OTel Collector con pipeline de batching + cola persistente + escritura en ClickHouse
- [x] Esquema de datos en ClickHouse, con migraciones versionadas
- [x] API de consulta (Next.js) con acceso al almacén encapsulado detrás de un repositorio propio
- [x] Dashboard (Quasar) que consume únicamente la API de consulta
- [x] Cifras por versión de prompt en la pestaña **Performance** del prompt (errores con su margen del 95 %, latencia, coste, 👍, evaluadores, errores por día y causas de fallo frente a otra versión) y gasto por usuario, versión o entorno en la tarjeta del Overview — [ADR-067](adrs/prompts/adr-067-prompt-registry-immutable-versions-and-tags.md) (actualizaciones). El usuario se toma de `enduser.id` (`user()` en los SDK, migración 016). La vista Breakdown y la comparación de entornos y usuarios se retiraron
- [x] Manifiestos de Kubernetes (`k8s/`) con las 5 piezas como servicios independientes
- [x] **Ingesta resiliente a escala** (backlog F10; hechas la fase 1, el servicio `ingest` aparte de la API de consulta; la fase 2, Prometheus y Grafana opcionales; la fase 3, Apache Kafka entre dos Collectors sin estado; la deduplicación de spans, ADR-099; la prueba de caos con 3 nodos y el autoescalado por CPU y por lag): servicio `ingest` aparte de la API de consulta, Prometheus y Grafana, broker (API Kafka) entre dos niveles de Collector sin estado, y deduplicación de spans en ClickHouse; la misma topología en local y en la nube — [ADR-098](adrs/infra/adr-098-durable-ingestion-pipeline-with-broker.md) y [ADR-099](adrs/storage/adr-099-deduplicated-span-storage.md)
- [x] Documentación y ejemplos de integración

---

## Fase 1.5: Gobierno - Autenticación y Control de Acceso

**Objetivo**: Antes de ampliar funcionalidad (Fase 2), cerrar el hueco de seguridad de Fase 1: hoy cualquiera con acceso de red puede leer el dashboard, llamar a la API de consulta o inyectar trazas falsas por OTLP. Esta fase introduce identidad (login federado con Google y Microsoft) y autorización (roles) sin romper el desacoplo de piezas definido en Fase 1.

### 1. Piezas necesarias

| # | Pieza | Problema que resuelve | Qué NO hace |
|---|---|---|---|
| 6 | **Autenticación (Identity)** | Verificar quién es la persona que entra al dashboard, delegando la verificación de credenciales a Google/Microsoft (OIDC) y emitiendo una sesión propia | No decide qué puede hacer esa persona una vez identificada |
| 7 | **Autorización (RBAC de 2 niveles: organización + experimento)** | Decidir, para cada petición a la API de consulta (pieza 4), si el usuario autenticado es `org_admin` de la organización dueña del experimento, o tiene membership (y con qué rol) en el experimento concreto | No gestiona el login ni almacena credenciales de terceros |
| 8 | **Almacén de identidad** | Persistir organizaciones, usuarios, la membership de organización (usuario, organización, `org_admin`), experimentos (cada uno pertenece a una organización), la membership de experimento (usuario, experimento, rol) y el vínculo con la cuenta de Google/Microsoft con la que iniciaron sesión | No es el almacén analítico de trazas (pieza 3); es un almacén transaccional distinto, con otro patrón de acceso |
| 9 | **Autenticación de agentes** | Verificar que quien envía trazas por OTLP (pieza 1 → pieza 2) es un agente/servicio autorizado a escribir, no cualquiera con acceso de red al Collector | No gestiona usuarios humanos ni sesiones de dashboard |

### 2. Arquitectura decidida

- **La autenticación humana y la autorización viven en la pieza 4 (API de consulta)**, igual que hoy toda lógica de almacenamiento vive ahí. La pieza 5 (dashboard) nunca valida permisos por su cuenta: solo redirige al login y adjunta la sesión en cada petición. Esto mantiene la regla de Fase 1 de que la pieza 5 solo habla con la pieza 4.
- **El almacén de identidad (pieza 8) es independiente del almacén analítico (pieza 3).** Usuarios, roles y sesiones son datos transaccionales (pocas filas, escrituras puntuales, necesidad de integridad referencial) muy distintos de las trazas (altísimo volumen, solo lectura agregada). Mezclarlos en ClickHouse sería forzar una herramienta OLAP a hacer de OLTP.
- **La autenticación de agentes (pieza 9) es un mecanismo aparte y más simple**: un token/API key por agente o servicio, validado en el borde de la pieza 2 (Ingestión), antes de que la traza llegue al almacén. No sustituye al login humano, resuelve un problema distinto (quién puede escribir, no quién puede leer).
- **Multi-tenant desde el modelo de datos: `Organización` contiene N `Experimento`.** Un experimento son las trazas + dashboard de un agente concreto (equivalente a "experimento" en otras plataformas de observabilidad de IA), y pertenece a exactamente una organización. Esto permite que una empresa agrupe todos sus agentes bajo una misma organización.
- **Evolución de roles (propuesta, [ADR-052](adrs/identity/adr-052-permission-based-roles-and-external-identity-mapping.md))**: los roles pasan a ser conjuntos de permisos guardados como datos, no comparaciones de nombre en el código. Experimento: `technical` y `business` (desaparece `admin` de experimento; invitar y gestionar API keys ajenas es del `org_admin`). Los roles se asignan a mano o desde un proveedor de identidad externo (grupos/roles del token OIDC, después SCIM 2.0) para conectar con Entra ID, SailPoint u Okta. Las fases A, B y C (permisos, roles `technical`/`business`, grupos del token OIDC y SCIM 2.0) están implementadas; la descripción de abajo es la versión original.
- **3 roles en total, en 2 niveles distintos:**
  - `org_admin` (nivel organización): tiene admin implícito sobre **todos** los experimentos de su organización, sin necesitar membership explícita en cada uno. Puede crear experimentos nuevos dentro de la organización e invitar usuarios (como `org_admin`, o directamente a un experimento como `admin`/`member`).
  - `admin` (nivel experimento): igual que `member`, más invitar a otros usuarios a ese experimento concreto (como `admin` o `member`). No tiene visibilidad sobre otros experimentos de la organización salvo que se le invite a ellos también.
  - `member` (nivel experimento): lectura sobre ese experimento (trazas, dashboard, métricas), generar su propia API key para instrumentar el agente (ver [ADR-016](adrs/README.md#retired-adrs)) y **anotar trazas** (etiquetas humanas, [ADR-037](adrs/evaluation/adr-037-human-annotations-storage-and-api.md)) y revisar las colas de anotación ([ADR-039](adrs/evaluation/adr-039-annotation-queues.md)) en las que figure como revisor ([ADR-051](adrs/README.md#retired-adrs)). No puede invitar ni gestionar a nadie, ni crear/editar rúbricas o colas.
- **Regla de autorización**: acceso a un experimento = `org_admin` de su organización **OR** membership directa en ese experimento. La pieza 7 evalúa ambas condiciones en cada petición.
- **Bootstrap**: cualquier usuario autenticado puede crear una organización nueva y se convierte en su primer `org_admin`. Crear un experimento dentro de una organización requiere ser `org_admin` de esa organización (ya no "cualquier usuario autenticado", como en la versión anterior de este documento).

### 3. Tecnología propuesta (a confirmar con ADR al implementar)

| Pieza | Tecnología candidata | Por qué |
|---|---|---|
| 6. Autenticación | Auth.js (NextAuth) con providers OIDC de Google y Microsoft (Azure AD) | Ya vivimos en Next.js (pieza 4, ver Fase 1); Auth.js resuelve el flujo OAuth/OIDC completo sin implementar el protocolo a mano |
| 7. Autorización | Middleware propio en la API de consulta, roles resueltos desde la pieza 8 | Evita acoplar la lógica de negocio de roles a una librería externa |
| 8. Almacén de identidad | PostgreSQL (instancia propia en el cluster kind) | Motor transaccional estándar, con integridad referencial para usuarios/roles; separado físicamente de ClickHouse |
| 9. Autenticación de agentes | API key estática por agente, validada en el OTel Collector (extensión de auth) o en un proxy delante de él | No requiere sesión ni OIDC — es máquina a máquina |

### Prerrequisitos antes de implementar esta fase

- ~~Definir el modelo de roles mínimo viable~~ — **Resuelto**: 2 roles (`admin`, `member`), scoped por experimento, sin rol global. Ver sección 2.
- ~~Registrar aplicaciones OAuth en Google Cloud Console y Microsoft Entra ID~~ — **Resuelto**: en `.env` están `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` y `MICROSOFT_APPLICATION_ID`/`MICROSOFT_TENANT_ID`/`MICROSOFT_CLIENT_SECRET`. Queda pendiente decidir el dominio/HTTPS del redirect URI si se despliega fuera de `localhost`.
- ~~Gestión de secretos~~ — **Resuelto por ahora**: en `.env` (fuera de git), igual que el resto de configuración local. Se revisita cuando se plantee desplegar en Cloud (entonces sí hará falta un secret manager real).
- ~~Decidir single-tenant o multi-tenant~~ — **Resuelto**: multi-tenant. `Organización` agrupa N `Experimento`, con un rol `org_admin` adicional a nivel organización. Ver sección 2.
- Esta fase requiere su propio ADR, dado que introduce una decisión de arquitectura importante: un segundo almacén de datos (PostgreSQL) además de ClickHouse. Ver [ADR-013](adrs/identity/adr-013-identity-postgres-and-oauth-rbac.md).

### Deliverables Fase 1.5

- [x] Decisión de modelo de roles: multi-tenant, `org_admin` (organización) + `admin`/`member` (experimento)
- [x] Registrar apps OAuth en Google Cloud Console y Microsoft Entra ID
- [x] Login con Google (OIDC) funcionando en el dashboard
- [x] Login con Microsoft/Azure AD (OIDC) funcionando en el dashboard
- [x] Almacén de identidad (PostgreSQL) con esquema de organizaciones / usuarios / experimentos / membership de organización (usuario, organización, `org_admin`) / membership de experimento (usuario, experimento, rol) / sesiones
- [x] Creación de organización: cualquier usuario autenticado puede crear una y pasa a ser su primer `org_admin`
- [x] Creación de experimento: solo un `org_admin` de la organización puede crear experimentos dentro de ella
- [x] Flujo de invitación a organización: un `org_admin` invita a otro usuario como `org_admin` de esa organización
- [x] Flujo de invitación a experimento: un `admin` (o `org_admin`) invita a otro usuario como `admin`/`member` de ese experimento
- [x] Middleware de autorización en la API de consulta aplicado a todos los endpoints existentes de Fase 1, evaluando `org_admin` OR membership de experimento
- [x] Autenticación por API key para agentes en el OTel Collector — implementada como proxy delante del collector, validando el key antes de reenviar OTLP; el collector en sí no tiene extensión de auth propia
- [x] ADR de la decisión de arquitectura (segundo almacén + estrategia de auth) — [ADR-013](adrs/identity/adr-013-identity-postgres-and-oauth-rbac.md)
- [x] Documentación de cómo dar de alta un usuario/agente nuevo — ver [README.md](../README.md#-alta-de-un-usuario-nuevo)

---

## Fase 1.75: Evaluación Offline

**Objetivo**: dar a quien usa la librería MemTrace la capacidad de evaluar la calidad de su propio agente contra un dataset de ejemplos — comparar versiones antes de desplegar, detectar regresiones — sin obligarle a depender del almacén ni de la API de MemTrace para definir su lógica de evaluación. Esta fase cubre solo evaluación **offline** (bajo demanda, contra un dataset curado); la evaluación **online** (muestreo continuo sobre tráfico de producción) queda fuera de alcance y se revisita en una fase futura.

> Nota de nomenclatura: aquí "ejecución de dataset" (`dataset_run`) es el resultado de correr un dataset completo contra una versión del agente. No debe confundirse con "Experimento" (Fase 1.5), que es la unidad multi-tenant de trazas+dashboard de un agente.

### 1. Piezas necesarias

| # | Pieza | Problema que resuelve | Qué NO hace |
|---|---|---|---|
| 11 | **Evaluador (`Evaluator`)** | Definir la métrica de calidad: una función que recibe `input`/`output`/`expected_output`/`trace` y devuelve un score | No ejecuta el agente, no decide de dónde vienen los datos ni qué se hace con el resultado |
| 12 | **Ejecutor de experimentos (`run_experiment`)** | Orquestar: iterar el dataset, invocar la función del agente (`task`) para cada item, correr los evaluadores sobre el resultado y agregar el resultado final | No es un servicio de MemTrace: corre dentro del proceso del propio usuario (script, notebook, job de CI) |
| 13 | **Fuente de dataset (`DatasetSource`)** | Dar acceso a los ejemplos a evaluar (input + output esperado) | No impone de dónde vienen: MemTrace ofrece un adaptador por defecto contra su propia API, pero el usuario puede pasar sus propios datos sin tocar esa API |
| 14 | **Sumidero de resultados (`ResultsSink`)** | Decidir qué pasa con los scores generados por una ejecución | No impone subirlos a MemTrace: por defecto los sube a su API, pero el usuario puede quedarse solo con el resultado en memoria o enviarlo a su propio sistema |
| 15 | **Almacén de datasets** | Persistir `dataset` / `dataset_item` / `dataset_run`: datos curados a mano, pocas filas, con integridad referencial | No es el almacén analítico de trazas (pieza 3) |
| 16 | **Almacén de scores** | Persistir los resultados de evaluación (un score por evaluador por traza), con el mismo perfil de volumen y escritura que las trazas | No decide qué se muestra (eso es la pieza 5) |

### 2. Arquitectura decidida

- **El ejecutor de experimentos (pieza 12) vive en el proceso del usuario, no es un servicio nuevo de MemTrace.** No hay backend que orqueste la ejecución; es una función de la librería que el usuario invoca desde su propio código (igual que hace la instrumentación de la pieza 1). Esto evita infraestructura nueva para esta fase.
- **`Evaluator` y `TaskFunction` son protocolos agnósticos de MemTrace.** Solo reciben tipos planos (`input`, `output`, `expected_output`, `trace`), nunca una clase propia de MemTrace. Un evaluador escrito para MemTrace es reutilizable fuera, y viceversa.
- **`DatasetSource` y `ResultsSink` son puertos con un adaptador HTTP propio como opción por defecto, nunca obligatoria.** El usuario puede pasar una lista de ejemplos local (sin llamar a la API de MemTrace) y puede desactivar la subida de resultados (`upload=False`) y recibir el resultado en memoria. Esto mantiene la librería desacoplada de la herramienta, siguiendo el mismo principio de puertos/adaptadores ya usado en la pieza 4 (`TraceRepository`).
- **Los scores (pieza 16) van a ClickHouse, no a Postgres.** Crecen al mismo ritmo que las trazas (un score por evaluador por traza), es un patrón de escritura por lotes y consulta agregada — el mismo criterio de volumen que ya separa trazas (ClickHouse) de identidad (Postgres) en ADR-013.
- **Los datasets (pieza 15) van a Postgres, junto al almacén de identidad de Fase 1.5.** Son datos curados a mano, pocas filas, editados con integridad referencial — mismo criterio que ya se aplicó a usuarios/organizaciones.
- **La API de consulta (pieza 4) gana endpoints nuevos, pero sigue siendo pasiva.** Expone lectura/escritura de datasets y scores; no orquesta ninguna ejecución. Todos los endpoints nuevos pasan por el mismo middleware de autorización de Fase 1.5.

### 3. Tecnología propuesta (a confirmar con ADR al implementar)

| Pieza | Tecnología candidata | Por qué |
|---|---|---|
| 11-14. SDK de evaluación | Python, dentro del paquete `memtrace` existente (`sdk/python/memtrace/ports` para los puertos (protocolos), `sdk/python/memtrace/adapters/outbound` para el adaptador HTTP por defecto) | Reutiliza la estructura hexagonal ya presente en el SDK (ver ADR-006, ADR-024) |
| 15. Almacén de datasets | PostgreSQL (misma instancia de la pieza 8, Fase 1.5) | Datos transaccionales de bajo volumen, ya tienes el motor |
| 16. Almacén de scores | ClickHouse (mismo almacén de la pieza 3) | Mismo perfil de volumen/consulta que las trazas |

### Deliverables Fase 1.75

- [x] Protocolos `Evaluator` y `TaskFunction` en el SDK, agnósticos de MemTrace
- [x] Función `run_experiment()` con ejecución client-side (sin servicio nuevo)
- [x] Puertos `DatasetSource` / `ResultsSink` + adaptador HTTP por defecto contra la API de MemTrace, con opción de desactivarlo
- [x] Evaluadores built-in básicos (ej. `exact_match`, `contains`) como punto de partida
- [x] Evaluadores LLM-as-judge (`Correctness`, `Faithfulness`) sobre una base `LLMJudgeEvaluator` y un puerto `LLMClient` agnóstico de proveedor — ver [ADR-029](adrs/README.md#retired-adrs)
- [x] Esquema `dataset` / `dataset_item` / `dataset_run` en PostgreSQL (`migrations/postgres/006_evaluation.sql`)
- [x] Tabla `scores` en ClickHouse (`migrations/clickhouse/005_scores.sql`)
- [x] Endpoints en la API de consulta: datasets, dataset_runs, scores — ver [Query API](../docs-site/platform/api.md)
- [x] Versionado automático de datasets (semver major/minor) con auditoría por item (autor/fecha de alta y de última edición) y gestión de datasets/items desde el dashboard — ver [ADR-031](adrs/datasets/adr-031-dataset-versioning.md) y [ADR-032](adrs/datasets/adr-031-dataset-versioning.md); historial con diff real entre versiones (cualquiera contra cualquiera) en [ADR-033](adrs/datasets/adr-031-dataset-versioning.md); el SDK puede fijar una versión concreta (`dataset_version="2.1"`) y leer datasets locales `.json`/`.jsonl`
- [x] Edición de items estilo hoja de cálculo en el dashboard con borrador local y **una versión por sesión publicada** (`POST .../changes`, nota y bump automáticos; pegar desde Excel, selección múltiple, búsqueda) — ver [ADR-041](adrs/datasets/adr-031-dataset-versioning.md)
- [x] Vista de comparación de `dataset_run` en el dashboard (`DatasetsPage.vue`, `DatasetRunDetailPage.vue`), navegación Datasets/Runs separada (`RunsPage.vue`)
- [x] Runs que registran siempre la versión exacta del dataset leída, subida incremental por lotes (run `running`/`completed`) y agregados locales en `ExperimentResult.summary()` — ver [ADR-034](adrs/README.md#retired-adrs)
- [x] Identidad del juez (modelo + huella de la rúbrica) guardada en cada score `llm_judge` — ver [ADR-043](adrs/README.md#retired-adrs)
- [x] Pestaña **Metrics → Offline evals** en el dashboard (Overview con veredicto de salud, tarjetas por evaluador con barra/sparkline y gráfica aprobados-vs-fallados del último run, útil con una sola run): tendencia por evaluador, vista de una run, comparación de dos runs (incluye cambios del dataset entre versiones) y latencia cuando hay trazas enlazadas. Sus límites iniciales (texto duplicado por evaluador, `Value` como String, sin latencia/tokens por item) están en [ADR-042](adrs/README.md#retired-adrs). El objetivo de pass rate (por defecto 80%) es configurable por evaluador desde su tarjeta en Quality trends (rol technical, tabla `evaluator_targets`; no en la rúbrica) — [ADR-108](adrs/evaluation/adr-108-evaluator-pass-rate-target-table.md), que sustituye al ADR-060
- [x] Almacenamiento de resultados dividido en `eval_items` (texto del item una vez) y `eval_scores` (valor tipado `ValueNum`), con latencia, tokens y coste de cada item leídos de su traza (el SDK abre una traza `eval.item` por item) y los chunks RAG leídos de los spans `retriever` (`memtrace.retriever.chunks`). Corte limpio de los datos anteriores — ver [ADR-044](adrs/evaluation/adr-044-eval-items-and-scores-tables-telemetry-from-traces.md)
- [x] Cierre de pendientes de evaluación — [ADR-045](adrs/README.md#retired-adrs): métricas de recuperación (`RecallAtK`, `MRR`, `HitRate`) como evaluadores del SDK con etiquetas `metadata.relevant_docs`; resumen por run guardado al completarse (`eval_run_summaries`); particionado mensual y TTL de 180 días solo sobre el texto de los items; usuario ClickHouse `api_writer` con solo `INSERT` en las tablas de evaluación; el juez registra el modelo que el proveedor sirvió realmente (`LLMReply`); promoción en lote desde el detalle de una cola y creación de score configs desde el panel de anotación; arreglo de una carrera en el reparto de la cola
- [x] Score configs (rúbricas de anotación por experimento, tipo inmutable, rango solo ampliable, archivado) en la API y en Admin → experimento → Score configs — fase A, primera mitad: [ADR-036](adrs/README.md#retired-adrs)
- [x] Anotación humana desde el detalle de traza: etiquetas por persona sobre la traza o un span, validadas contra las score configs, editables y retirables, junto a los scores automáticos de la misma traza (tabla `annotations` en ClickHouse) — fase A, segunda mitad: [ADR-037](adrs/evaluation/adr-037-human-annotations-storage-and-api.md)
- [x] Colas de anotación: lotes de trazas (o items de run) a revisar con una rúbrica de score configs, reparto *pull* con lease de 15 min, varias anotaciones independientes por item, progreso por revisor y pantalla de revisión en el dashboard (estado en PostgreSQL, etiquetas en ClickHouse) — fase C: [ADR-039](adrs/evaluation/adr-039-annotation-queues.md)
- [x] Feedback de usuario final (👍/👎): voto ligado a la traza de la respuesta en ClickHouse (`user_feedback`), endpoint con API key de agente o sesión, `memtrace.feedback()` en el SDK, columna y franja de color en trazas/conversaciones, satisfacción y desalineación con la revisión humana en el resumen, y 👍/👎 en el panel «Talk» y en el Weather Assistant (campo `chat_trace_id_field`) — [ADR-062](adrs/observability/adr-062-end-user-feedback-on-traces.md)
- [x] Revisores explícitos por cola: cada cola lleva la lista de personas que pueden anotar (tabla `annotation_queue_reviewers`), `requiredAnnotations` no puede superar su tamaño y las colas anteriores se migran con los miembros del experimento — [ADR-051](adrs/README.md#retired-adrs)
- [x] Resultados de cola para el perfil técnico: pestaña Results (qué respondió cada revisor por item y criterio, desacuerdos), resolución del técnico en una capa aparte (`annotation_queue_resolutions`, las etiquetas no se tocan) y promoción a dataset de las filas elegidas con la respuesta correcta que escribe el técnico; detalle de cola en pestañas Summary / Results / Settings, enlace a los datasets que ya contienen cada traza, colas de cada traza en su panel Annotate, botón Annotate por turno en Conversations y Review solo para los revisores de la cola — [ADR-050](adrs/README.md#retired-adrs)
- [x] Respuesta revisada como expected output en la promoción de colas (`useObservedOutput`, opt-in), Resolve en ventana completa con conversación y "Verdict" / "Correct answer" separados — [ADR-061](adrs/README.md#retired-adrs)
- [x] Acuerdo juez-humano e inter-anotador de solo lectura (kappa de Cohen, matriz de confusión, MAE/Pearson/Spearman, lista de desacuerdos) sobre un run o una cola, en la página del run y en el detalle de la cola — fase D: [ADR-040](adrs/README.md#retired-adrs). Incluye el muestreo aleatorio reproducible al poblar una cola y la procedencia de cada item (enmienda de [ADR-039](adrs/evaluation/adr-039-annotation-queues.md))
- [x] Promoción de traza a item de dataset desde el detalle de traza ("Add to dataset"): entrada copiada y editable, respuesta correcta escrita por la persona, UNA versión major por llamada, sin duplicados y con la procedencia (`promotedFrom`) protegida en el servidor — fase B: [ADR-038](adrs/datasets/adr-031-dataset-versioning.md). La promoción en lote desde una cola ya está en la UI ([ADR-045](adrs/README.md#retired-adrs)) y el test de integración contra Postgres se ha ejecutado
- [x] **Datasets como ficheros y hoja de cálculo** en el dashboard: lista en cuadrícula de tarjetas (o tabla), creación soltando un `.csv`, `.jsonl` o `.xlsx`, carpetas de un nivel, renombrar y duplicar, y la pestaña Items con letras de columna, caja de nombre, barra de fórmulas y barra de estado. La lista de la API añade `itemCount`, `updatedAt` y `folderId` (tabla `dataset_folders`, migración 061) — ver [ui-conventions](ui-conventions.md#8-datasets-ficheros-y-hoja). Backlog M3 hecho
- [x] **Categoría de dataset** (funcional, seguridad, regresión, otra; opcional): columna `datasets.category` (migración 052, sin ADR: aditivo y reversible), `PATCH` del dataset, etiqueta en tarjeta/lista y filtro en el dashboard
- [x] **Run offline** desde el dataset: el dashboard genera `run_eval.py` + `.env` (dataset y versión, métricas, entorno del agente vía su `chat_path`) sin secretos y sin endpoint nuevo; el ejecutor sigue en el proceso del usuario (ADR-028). Faithfulness y retrieval quedan fuera porque necesitan el contexto en el proceso del agente
- [x] ADR de la decisión de arquitectura — ver [ADR-028](adrs/evaluation/adr-028-offline-evaluation-decoupled-sdk.md)
- [x] Documentación y ejemplos de integración — `docs-site/library/evaluation.md`, `examples/scripts/05_eval_dataset_source_memtrace.py`
- [x] **Datos sintéticos y origen de cada item** — [ADR-111](adrs/datasets/adr-111-llm-generated-dataset-items.md): «Generar similares» con el modelo de IA de la organización (propone, la persona revisa y solo lo aceptado entra) y origen real / manual / sintético por item. **Pendiente**: generar desde la lista de trazas
- [x] **RAG assistant** (`examples/rag_assistant/`, FAQs de Iberia con datos de ejemplo) como segundo agente de referencia, centrado en recuperación: span `retriever` con los fragmentos devueltos, métricas `RecallAtK`/`MRR`/`HitRate` sobre un dataset con `relevant_docs`, preguntas fuera de alcance, prompt `faq-system` del registro y 👍/👎. Retriever detrás de un puerto (sin ADR: se puede cambiar sin tocar contratos): embeddings de Gemini + base vectorial local SQLite por defecto y BM25 como alternativa sin red. **Pendiente**: workflows de CI/despliegue (ADR-064)
- Descartado por ahora: evaluación online (muestreo continuo sobre tráfico de producción)
- [x] Rediseño del dashboard (sistema de diseño "Mediterráneo", navegación de 5 secciones, portada Overview con "Needs attention", vista previa en Conversations, pestañas Conversation/Technical trace, bandeja de Review y Evaluations con comparación de runs) — ver [ADR-048](adrs/ui/adr-048-mediterranean-design-system-and-simplified-navigation.md). Las pantallas siguen consumiendo solo la API de consulta. Incluye título y coste por conversación, aviso de trazas mal valoradas por revisores y la interfaz completa en inglés — ver [ADR-049](adrs/README.md#retired-adrs)
- [x] Detalle de traza más legible: la pestaña **Conversation** muestra los pasos con los que se construyó la respuesta (guardarraíles, fragmentos recuperados con fuente y puntuación, llamadas a tools con lo que pidieron y devolvieron) para el perfil de negocio, y **Technical trace** gana una franja resumen, filtros por tipo, guardarraíles agrupados, el paso más lento marcado y argumentos/resultados en tabla. Solo dashboard: se calcula sobre los spans que ya devuelve la API — ver [ui-conventions](ui-conventions.md#10-detalle-de-traza-pasos-de-la-respuesta-y-traza-técnica). **Pendiente**: marcar qué fragmentos usó la respuesta (hoy la traza no lo registra)

- [x] Apariencia ampliada de la organización y modos de visualización del asistente: color secundario, fuente (lista cerrada de pilas del sistema), nombre del asistente y tres modos (burbuja, panel lateral, pantalla completa en pestaña nueva) con modo por defecto/permitidos de la organización y preferencia personal; el chat hereda el tema — [ADR-063](ui-conventions.md). Ampliado (R6) con la vista preferida en la cuenta, avatar y mensaje de bienvenida del asistente, temas predefinidos y paletas cerradas de gráficas
- [ ] Registro de asistentes (gobernanza de la IA): **un experimento es un agente** ([ADR-054](adrs/governance/adr-054-experiment-is-an-agent.md): la ficha vive en el experimento, sin paso de registro), ficha por experimento con despliegues DEV/PRE/PRO, estado de `/health`, conexiones (MCP, tools, agentes) declaradas y observadas, y quién puede llamar a cada entorno — [ADR-053](adrs/governance/adr-053-assistant-registry-data-model.md). **Hecho**: modelo de datos (migraciones 021-024), permisos `governance:*` y `assistant:manage`, repositorio, servicio, API de consulta y pantallas del dashboard (catálogo en tarjetas y ficha con Environments y Connections; guía en `docs-site/platform/assistants.md`). worker de sondeo de `/health` (CronJob por minuto, protección SSRF, «Comprobar ahora»). sincronización periódica de las tools observadas (cada 10 min, en el mismo CronJob). **Chat con el agente**: `chat_path` por agente (igual en todos los entornos, el host sale del despliegue) con su contrato JSON, proxy en la API con protección SSRF y panel flotante «Talk» en el dashboard — [ADR-055](adrs/governance/adr-055-agent-chat-endpoint-and-proxy.md). **Servidores MCP observados desde spans**: el SDK marca la tool con `memtrace.mcp_server` (Pydantic AI automático, resto con `attributes=`), la sincronización registra el servidor y enlaza sus tools, y su uso es la suma de las suyas — [ADR-056](adrs/README.md#retired-adrs). **Agentes observados**: los SDK marcan `memtrace.peer_agent` (sub-agentes, handoffs y A2A) y la sincronización los registra con la hora de sus spans (ADR-053 §9). **Alerta de drift** (campana, correo opcional y traza de evidencia, ADR-053 §10) y demo en el weather assistant
- [x] Clasificación de riesgo de los agentes y retención por nivel (AI Act, arts. 9, 13, 26) — [ADR-102](adrs/governance/adr-102-agent-risk-classification.md), [ADR-084](adrs/storage/adr-084-data-protection-retention-masking-audit-and-export.md) ampliado: nivel `minimal | limited | high` (NULL = sin clasificar), finalidad prevista y limitaciones en la ficha del experimento; clasifica `governance:manage` y solo `org_admin` puede bajarlo; cada cambio queda en la auditoría (`risk.classify`). **Retención centralizada**: un plazo por nivel y organización (`risk_policies`, migración 051), único sitio donde se configura (se eliminan el valor por organización y el override por experimento); `high` y sin clasificar no bajan de 180 días (art. 26.6, también como restricción de la base de datos), máximo 365; bajar un plazo pide confirmación con la vista previa de agentes y spans afectados. Pantalla Settings › Governance › «Risk & retention» (nivel de cada agente y plazo de cada nivel), insignia y filtro en el catálogo y dato «Risk» en la ficha. Guía en `docs-site/platform/data-protection.md` y `assistants.md`. **Pendiente**: requisitos por nivel en los gates (aprobación en PRO, antigüedad máxima de la evaluación; ADR-102 §5) y borrar las columnas `trace_retention_days` sin uso
- [ ] Despliegue desde MemTrace con versión de código en las trazas (**decidido, sin implementar**): MemTrace no despliega, **dispara el CI/CD del repo del agente** (GitHub Actions / GitLab / Bitbucket) y observa el resultado; botón Deploy por entorno, historial `deploy_runs`, y solo se despliega un commit con una evaluación offline exitosa de ese mismo SHA (salida de emergencia auditada para `org_admin`) — [ADR-064](adrs/governance/adr-064-ci-triggered-deployments-with-evaluation-gate.md). El CI inyecta el SHA en el build, el SDK lo lee y lo pone en cada traza y evaluación (`vcs.repository.ref.revision`) — [ADR-065](adrs/observability/adr-065-code-revision-on-traces-and-evaluations.md). **Fase 1 hecha**: `repo_url`/`repo_provider`/`deploy_workflow` por agente y `deploy_ref` por entorno (migración 029, API y dashboard), y el SDK envía `vcs.repository.ref.revision` en cada traza (queda en `ResourceAttributes`). Fases: (1) repo y rama por entorno + atributo de revisión en el SDK; (2a **hecha**: columna `Revision` en ClickHouse (migración 011) con filtro `revision` en trazas, conversaciones y spans; los runs de evaluación guardan el commit y si el árbol estaba sucio (migración Postgres 030); el dashboard enlaza el SHA al commit, filtra por versión y muestra el snippet de CI en la ficha) (2b **hecha**: regla pura `deploy-gate`, servicio de solo lectura y `GET .../assistant/deploy-gate?sha=`; el rollback queda a la espera del historial `deploy_runs` de 2c) (2c **hecha** salvo lo que exige una GitHub App real: puerto `CiDispatcher` + adaptador GitHub App, `deploy_runs` (migración 031), permiso `deploy:run`, `GET/POST .../deploy`, historial, webhook firmado y botón Deploy con modal del gate; GitLab.com hecho (token cifrado por agente); faltan Bitbucket, GitLab en servidor propio, aprobaciones en PRO, promoción, botón de rollback y alerta de desviación) conexión GitHub (App), gate, botón Deploy y estado por webhook; (2.5 **hecho salvo el destino de despliegue**, que sigue sin decidir y hace fallar a propósito el último paso del workflow) **Weather assistant como implementación de referencia**: Dockerfile con `GIT_SHA`, workflow de CI que ejecuta sus evaluaciones etiquetadas con el commit, workflow de despliegue con `workflow_dispatch` (`sha`, `environment`) y alta en MemTrace con repo y rama por entorno — [ADR-064](adrs/governance/adr-064-ci-triggered-deployments-with-evaluation-gate.md); **gate en el PR hecho** (fase 3 del ADR): MemTrace publica el check `memtrace/eval-gate` en el commit evaluado (opt-in por agente, solo GitHub, veredicto absoluto) y una regla de rama lo hace obligatorio; (4) GitLab/Bitbucket, aprobaciones en PRO, promoción entre entornos, rollback y alerta de desviación

---

## Fase 1.8: Gestión de Prompts — el prompt como hipótesis con evidencia

**Objetivo**: no un simple versionado de texto, sino un registro donde cada versión lleva medida su calidad, coste y errores, y donde mover un prompt a producción es una decisión respaldada por esa evidencia. Decisión y dirección: [ADR-067](adrs/prompts/adr-067-prompt-registry-immutable-versions-and-tags.md).

- [x] **1. Registro**: el prompt es de la organización y se asocia a uno o varios agentes; versiones inmutables con variables `{{x}}`, tags de entorno (`dev`/`pre`/`pro`, los entornos de la organización) y libres con historial de movimientos, diff entre versiones, archivar en vez de borrar; permisos `prompt:read|write|promote` (migración 032, API, dashboard, `docs-site/platform/prompts.md`)
- [x] **2. SDK y enlace con trazas** — [ADR-068](adrs/prompts/adr-068-prompt-handle-trace-link-and-usage-report.md): `prompts.get()` devuelve un *handle* que se resuelve al usarlo (los prompts se cargan en el `lifespan`), refresco en segundo plano del tag (`304`), `default=` y caché en disco si MemTrace está caído, `as_callable()` para Pydantic AI y `prompt_middleware()` para `create_agent` de LangChain 1.x, atributos `memtrace.prompt.*` en el span (columnas materializadas en ClickHouse, migración 012, filtros `promptName`/`promptVersion`) y versión realmente en uso por agente y entorno (latido, migración 033, panel «In use right now»). `compile()` medido: p99 ≈ 0,06 ms, sin red
- [x] **3. Evidencia por versión** — [ADR-069](adrs/README.md#retired-adrs): para cada versión, sobre las trazas que la usaron, nº de trazas, tasa de error (cualquier span fallido), latencia p50/p95, coste por traza (mínimo marcado si falta algún precio), causas de error de negocio, 👍 del usuario y resultados de los evaluadores offline (por el `trace_id` de cada item); `GET /experiments/{id}/prompts/{promptId}/evidence`; pestaña Evidence y bloque «How it behaved» en Compare con mejor/peor/sin cambio y aviso de muestra pequeña (<30 trazas). Probado contra ClickHouse 23.8. **Pendiente**: anotaciones humanas, serie temporal por versión, control de tráfico/cohortes
- [x] **4. Promoción con garantías** — [ADR-070](adrs/prompts/adr-070-prompt-promotion-gate.md): política opt-in por prompt (dataset de evaluación y nº de runs seguidos que deben pasar); con política, `pre` y `pro` (todos los entornos menos el primero) exigen una evaluación exitosa de ESA versión, que se encuentra por item → traza → marca de prompt; mismo criterio que el gate de despliegue (`judgeRun`, objetivos de las score configs); rollback sin reevaluar (no si fue un bypass); bypass solo con `governance:manage` y motivo, auditado en el historial; vista previa del veredicto y panel de política en la pestaña Tags. Probado de punta a punta contra Postgres y ClickHouse. **Pendiente**: límites de coste/latencia, permiso propio para editar la política. La aprobación de una segunda persona está resuelta en el punto 10 ([ADR-076](adrs/governance/adr-076-prompt-approvals.md))
- [x] **5. Playground contra el asistente real** — [ADR-071](adrs/prompts/adr-071-playground-against-the-real-agent.md): MemTrace llama al chat del agente (ADR-055) con un token efímero (120 s, solo se guarda su hash) en la cabecera `x-memtrace-prompt-override`; el SDK lo presenta a MemTrace con su API key y obtiene esa versión SOLO para esa petición (sin secreto compartido: MemTrace valida el token). `applied` dice con certeza si el agente lo aplicó. Opt-in en el agente (`MEMTRACE_ALLOW_PROMPT_OVERRIDE`, `PromptOverrideMiddleware`), nunca contra producción, `prompt:write`; hasta dos versiones en paralelo, reejecutar una traza real desde su página; las trazas del playground no cuentan como evidencia ni para el gate. Probado de punta a punta (SDK ↔ API ↔ Postgres) y con aislamiento entre peticiones concurrentes. **Pendiente**: reejecutar turnos anteriores de una conversación, límite de ejecuciones por minuto
- [x] **6. Del fallo al prompt** — [ADR-072](adrs/prompts/adr-072-drafts-and-fixes-from-failures.md): las versiones pueden ser **borrador** (se prueban en el asistente real y se evalúan por número, pero no reciben tags ni son «la última»; solo una persona las publica o descarta; el número de versión no se reutiliza jamás). Pestaña «Fix a failure» y botón «Fix with a prompt change» en una traza fallida: muestra el paso que falló, parte de la versión que usó la traza y guarda el borrador con el fallo como origen; «Test it on this case» lo prueba contra la versión base. En el SDK, `prompts.propose_fix(name, cases, llm)` usa el LLM y la clave del propio equipo (la misma interfaz que los jueces), rechaza propuestas que cambian las `{{variables}}` y guarda un borrador por la API key del agente (`POST /prompts/drafts`, que solo puede crear borradores). El fallo se **elige de una lista** de las trazas recientes del prompt con error, score bajo, etiqueta humana negativa o 👎 del usuario ([ADR-077](adrs/README.md#retired-adrs)), sin pegar un id. **Pendiente**: edición de un borrador in situ. La revisión por una segunda persona antes de publicar está resuelta en el punto 10 ([ADR-076](adrs/governance/adr-076-prompt-approvals.md))
- [x] **7. Fragmentos reutilizables** — [ADR-073](adrs/prompts/adr-073-reusable-fragments.md): un fragmento es un prompt de otro tipo; `{{> tono@pro}}` (ref obligatoria: tag o número) se resuelve y se **fija a la versión exacta al guardar**, así el SDK sigue sirviendo texto ya resuelto y una versión significa siempre el mismo texto. Un cambio en el fragmento llega a los prompts como **borrador** (`rebuild`, `rebuild-dependents`), nunca solo. «Used by» en el fragmento, tarjeta «Includes» con aviso de desactualizado y vista Source/Resolved en el prompt. **Pendiente**: fragmentos anidados
- [x] **8. Mapa de dependencias** — [ADR-074](adrs/README.md#retired-adrs): pestaña «Dependencies» (agentes que lo leen y lo que sirve cada uno por entorno, dataset de la política, fragmentos que incluye y prompts que lo incluyen) y, al promover, «Who receives it»: qué agentes recibirían el cambio, cuáles están fijados a una versión y qué prompts quedarían atrás si es un fragmento. Es información, nunca bloquea (eso es el gate). **Pendiente**: runs y trazas por dependencia (están en Evidence)
- [x] **9. Reproducir conversaciones en el playground** — [ADR-075](adrs/README.md#retired-adrs): al cargar una traza se traen los mensajes anteriores de su conversación (editables) y el agente los recibe antes, en la misma sesión, con la versión que se prueba. Las respuestas anteriores se regeneran; requiere `sessionField` en el chat del agente
- [x] **10. Aprobaciones de cambios** — [ADR-076](adrs/governance/adr-076-prompt-approvals.md): opt-in y configurable por **acción y paso**. Publicar una versión es un «pull request» (nace como borrador y se publica al aprobarse; solo el perfil `technical` aprueba) y mover el tag de cada entorno tiene su propia regla (p. ej. `dev`: un técnico; `pre`/`pro`: un técnico y uno de negocio). Cada regla pide N aprobaciones por perfil y/o aprobadores por defecto que deben aprobar sí o sí, y se pueden añadir más aprobadores a una solicitud sobre la marcha. La **organización pone el suelo y un experimento solo puede endurecerlo** (se apilan: mayor mínimo por perfil, unión de aprobadores), salvo una **excepción por experimento y paso** que concede un `org_admin` (migración 045, auditada) para equipos de una sola persona. Quien pide nunca cuenta como aprobador, un rechazo cierra la solicitud, una solicitud sin respuesta caduca a los 7 días, el rollback no pide aprobación y el gate de evaluación (ADR-070) se sigue comprobando al ejecutar. Permisos `prompt:approve` y `approval:manage` (migración 038), pestaña Approvals en la administración de la organización y del experimento, pestaña Approvals en el prompt y bandeja «Waiting for your approval». La misma tabla de solicitudes servirá para las aprobaciones en PRO de los despliegues (ADR-064). **Pendiente**: aviso por email a los aprobadores, aprobadores por grupo/rol del IdP, reasignar un aprobador de una solicitud abierta, delegación
- Descartado: despliegue progresivo automático (canary con rollback)

---

## Fase 1.9: Protección de datos — PII, retención, auditoría y exportación

**Objetivo**: que una empresa pueda adoptar MemTrace sin que los datos personales de sus usuarios acaben en el almacén y pueda responder a quién los vio, cuánto tiempo se guardan y cómo sacarlos. Decisión: [ADR-084](adrs/storage/adr-084-data-protection-retention-masking-audit-and-export.md). Guía de usuario: `docs-site/platform/data-protection.md`.

- [x] **Enmascarado de PII con `****` antes de escribir**: capa del SDK (Presidio, opt-in, cubre nombres) y capa del Collector (`transform/pii`, siempre activa, formatos fijos: email, tarjeta, IBAN, DNI/NIE, SSN, teléfono, IPv4). La misma máscara fija `****` para secretos y datos personales; los nombres y el texto libre solo los cubre el SDK. Pruebas contra el Collector real en `scripts/check_collector_pii.py`
- [x] **Retención de trazas configurable**: por organización y, más corto, por experimento (1-365 días, 30 por defecto); CronJob diario `retention-purge` con un usuario de ClickHouse de privilegios mínimos (`retention_worker`); el TTL de las tablas pasa a ser el techo (365 días). Permiso `retention:manage` (`org_admin`). **Pendiente**: el dashboard solo consulta 30 días como máximo
- [x] **Registro de auditoría** (`audit_log`, PostgreSQL, solo se añade): aperturas de contenido de trazas y conversaciones, exportaciones, cambios y purgas de retención, altas de miembros y claves de API. Consulta en Admin con `audit:read` (`org_admin`); retención propia de un año
- [x] **Exportación en JSON Lines** de trazas, anotaciones, feedback y scores (hasta 31 días y 2.000.000 de registros por fichero), registrada en la auditoría antes del primer byte. Permiso `data:export` (`technical`; `org_admin` no lee datos por diseño)
- [x] **Registro completo y exportable**: también accesos (SSO, SCIM, tokens), decisiones de gobierno, despliegues, prompts y borrados; descarga del registro en JSON Lines (`audit:read`) y comprobante con nº de registros y SHA-256 para cada exportación. **Pendiente**: envío nocturno a un almacenamiento compatible con S3 y guía para SIEM

---

## Fase 1.95: Monitorización activa — alertas y presupuestos de coste

**Objetivo**: que MemTrace avise cuando algo va mal en lugar de esperar a que alguien abra el dashboard. Decisión: [ADR-086](adrs/observability/adr-086-alerts-and-cost-budgets.md). Guía de usuario: `docs-site/platform/alerts.md`.

- [x] **Alertas por umbral** sobre tasa de error, latencia p95, coste, satisfacción del usuario final y gráficas personalizadas guardadas (un solo número). CronJob `alerts-evaluate` cada 5 minutos; máquina de estados `ok / firing / no_data` con mínimo de observaciones (poca muestra no dispara) y sin que la falta de datos resuelva una alerta; avisos al disparar, al resolverse y recordatorios opcionales
- [x] **Avisos por email a una lista de direcciones por regla** (hasta 10, sin cuenta de MemTrace): un correo por destinatario, escapado, sin contenido de trazas, con un tope de 100 correos diarios por organización; el resto se registra y se ve en la app
- [x] **Presupuesto mensual de coste por agente** con avisos de umbral, de superado y de previsión (una vez por mes y nivel), calculado sobre un coste diario guardado para que no dependa de la retención de trazas
- [x] **Pantalla Overview › Alerts** (reglas, presupuesto, historial) y **campana** con las alertas disparadas en los agentes que se pueden leer. Permiso `alert:manage` (`technical`); cada cambio queda en la auditoría
- [x] **Notificaciones de la campana** (rediseño): además de las alertas disparadas, avisos recientes (alertas resueltas y avisos de presupuesto, últimos 14 días) con lo no leído marcado por persona y «Mark all as read». El feed sale de `alert_events` y `budget_notifications`, sin tabla propia; solo se guarda hasta cuándo ha leído cada persona (migración 044) y el gasto del mes de cada aviso de presupuesto (migración 046) — [ADR-094](adrs/observability/adr-094-in-app-notification-feed.md)
- [x] **Calidad por modelo junto al precio** (Costs › Model pricing): el Elo del leaderboard de texto de Arena (dataset público de Hugging Face, CC BY 4.0) junto al precio de LiteLLM. Los nombres solo coinciden en parte, así que lo exacto se enseña y lo parecido (sufijo de esfuerzo o fecha) espera a que una persona con `pricing:manage` lo confirme, por organización; la campana avisa solo de los modelos que el agente usa. Worker `model_quality` (CronJob diario, falla cerrado), tabla ClickHouse `model_quality` (migración 015) y decisiones en Postgres `model_quality_matches` (048) — [ADR-025](adrs/pricing/adr-025-model-pricing-catalog-sync.md), ampliación. Guía de usuario: `docs-site/platform/model-pricing.md`
- [x] **Alertas de seguridad y de calidad en evaluaciones** (**hecho salvo el descuento del ruido de `repeats`**, actualización del [ADR-086](adrs/observability/adr-086-alerts-and-cost-budgets.md)): métricas `security_detections` y `security_blocked` sobre los spans `security.*` (ventana temporal, filtros por detector y severidad, sin contar los runs de red team); y reglas de calidad por evento sobre el último run offline de un dataset o prefijo (`redteam/` incluido), en modo absoluto o de caída respecto al run anterior, descontando el ruido medido con `repeats`; más una regla «sin evaluar en N días». Los runs offline los lanza una persona o el CI del agente, no MemTrace
- [x] **Registro de incidentes graves** (AI Act, arts. 72-73, [ADR-112](adrs/governance/adr-112-serious-incident-register.md)): incidentes abiertos desde una alerta o a mano, plazo de 15, 10 o 2 días, responsable, historial, avisos por email, informe imprimible y lectura por MCP. Guía: `docs-site/platform/incidents.md`. MemTrace no envía nada a la autoridad
- Descartado por ahora: webhooks (Slack, Teams, PagerDuty) y alertas de satisfacción por versión de despliegue. Coste por usuario, conversación y la tendencia con proyección (M5) están hechos; ver el [backlog](backlog.md)

---

## Fase 1.96: Seguridad multi-tenant — que una consultora pueda operar a varios clientes

**Objetivo**: que cualquiera pueda usar la plataforma, incluida una consultora que gestiona los datos y los agentes de todos sus clientes, sin que los datos de un cliente puedan llegar a otro. Línea base y lista completa de lo que falta: [ADR-087](adrs/cybersecurity/adr-087-multi-tenant-security-baseline.md).

- [x] **Aislamiento por experimento en ClickHouse**: todo acceso a los datos lleva un `TenantScope` obligatorio y `ExperimentId` forma parte de las claves; lecturas por id acotadas, `/services` con sesión, migración 014 y backfill de las filas anteriores — [ADR-088](adrs/cybersecurity/adr-088-strict-tenant-isolation-in-clickhouse.md)
- [x] **La pasarela de ingesta fija la identidad del tenant** (`service.name` y `memtrace.experiment_id` salen de la API key, no de lo que diga el agente) — [ADR-089](adrs/cybersecurity/adr-089-ingestion-identity-binding.md)
- [x] **Collector solo detrás de la pasarela** (HTTP + token interno, sin gRPC), `NetworkPolicy` con denegación por defecto y usuarios de ClickHouse con mínimo privilegio — [ADR-090](adrs/cybersecurity/adr-090-network-segmentation-and-collector-access.md). *Pendiente*: comprobar las políticas en un clúster con un CNI que las aplique
- [x] **Frontera de cliente**: una organización por cliente y relación partner con grants por persona y por cliente, revocables por el cliente — [ADR-091](adrs/cybersecurity/adr-091-client-boundary-for-multi-client-organizations.md). pantallas del dashboard (Admin › Partners y Clients); un grant de partner nunca incluye exportar datos
- [x] **Cabeceras de seguridad y límites de la ingesta** (CSP verificada en Chromium, límite por experimento y por origen con claves inválidas) — [ADR-092](adrs/cybersecurity/adr-092-security-headers-and-ingest-rate-limits.md)
- [x] **Auditoría de la frontera de cliente** sobre el registro de la Fase 1.9 (`audit_log`): altas y bajas de relaciones partner y de grants, y cada acceso de una consultora a los datos de un cliente (`partner.access`), legibles por el cliente con `audit:read` — [ADR-093](adrs/cybersecurity/adr-093-audit-of-consultancy-access.md)
- [ ] P1 (ADR-087) pendiente (hechos TLS y HSTS, pods de las bases de datos sin root y usuarios mínimos para los jobs, ADR-090; el cifrado en reposo lo pone la infraestructura; secretos con External Secrets, rotación y rechazo de los de desarrollo, ADR-087; límites de uso en toda la API, ADR-092): cuotas configurables por tenant, borrado y retención por cliente, política de PII en el servidor, flujos hacia terceros (jueces LLM, playground). Detalle completo en [security-pending.md](security-pending.md)
- [ ] P2 (ADR-087): políticas de fila en ClickHouse, políticas de sesión, escaneo de la cadena de suministro en CI, copias de seguridad cifradas, pentest y cumplimiento
- [ ] **Seguridad de los agentes observados** (**hecho en los SDK Python y TypeScript, con hooks de una línea para LangChain/LangGraph y OpenAI Agents, endpoint, la pantalla Security monitor en Watch y el ASR de los runs de red team en Evaluations › Runs; pendiente el gate de despliegue**): red team como un run de evaluación más (ataques por categoría OWASP LLM Top 10, jueces de seguridad, tasa de éxito del ataque) y detectores deterministas en el agente que emiten spans `security.*` (secretos, PII, fuga del system prompt, `ToolPolicy` con modos `observe`/`warn`/`enforce`), apoyados en librerías existentes. Sin detector de inyección en producción: se mide offline — [ADR-103](adrs/cybersecurity/adr-103-agent-security-red-team-and-runtime-detectors.md). Hecho (2026-12-15): cada run de evaluación lleva un tipo (`kind`: `quality` o `redteam`) que envía el SDK y valida la API; Runs muestra un badge y un filtro por tipo, y la pantalla Red team lista solo los `redteam`. Hecho (2026-12-11): paridad en el SDK TypeScript con escenarios de conformidad compartidos (`sdk/conformance/security/`) y hooks de una línea (`security.langchain_middleware` / `securityMiddleware`, `security.openai_agents_tools` / `protectTools`). Pendiente: benchmark de latencia de los detectores en CI, adaptador opcional de detector de inyección y requisito de seguridad en el gate de despliegue (ADR-064)

---

## Acceso programático: el Claude Code de cada persona sobre MemTrace

**Objetivo**: que lo que hace una persona en el dashboard lo pueda hacer también su propio Claude Code (entender trazas, prompts, datasets, evaluaciones). Anthropic no permite que un producto de terceros ofrezca el login de claude.ai ni enrute tráfico por las suscripciones de los usuarios, así que MemTrace no aloja Claude Code: la persona lo ejecuta en su máquina y MemTrace es el servidor de herramientas al que se conecta.

- [x] **Fase 1, solo lectura**: tokens de acceso personales (Settings > Access tokens; caducan, se revocan, solo se guarda su hash) y un servidor MCP en la API (`/api/mcp`) cuyas herramientas son las lecturas de la API de consulta, con los permisos de quien lo usa — [ADR-110](adrs/identity/adr-110-personal-access-tokens-and-mcp-server.md), guía en `docs-site/platform/mcp.md`
- [x] **Límite de uso en `/api/mcp`**: 120 peticiones por minuto y por token (`MCP_RATE_LIMIT_PER_MINUTE`), con `429` y `Retry-After` — ADR-110 (actualización)
- ~~Fase 2, escritura con confirmación humana~~ y ~~OAuth para clientes MCP~~: **descartados por ahora** (decisión de Marta, 2026-12-19): el MCP se queda de solo lectura y con token personal
- [ ] **Fase 3, asistente dentro del dashboard** (sin fecha): panel de chat con Claude Code ejecutado por el servidor con clave de API o facturación vinculada (cada organización paga lo suyo); el login de suscripción no es una opción salvo aprobación escrita de Anthropic

---

## Fase 2: Mem - Aprendizaje Iterativo del Agente

**Objetivo**: Convertir los fallos de un agente en lecciones duraderas, guardarlas por agente, aplicarlas para que no se repita el error y proponer arreglos ahora, midiendo si funcionaron. Diseño completo en [phase_2_design.md](archive/phase_2_design.md).

**Principio**: Mem propone, las personas aprueban y la Fase 1 gobierna y mide. Una lección solo llega al agente si está aprobada, versionada por entorno y sellada en la traza.

**Datos**: lo derivado de las trazas (episodios, resultado, embeddings, clusters) en ClickHouse; lo que decide una persona (lecciones, estado, aprobaciones) en Postgres. ArcadeDB solo para el grafo de la fase 2.4 ([ADR-100](adrs/storage/adr-100-arcadedb-knowledge-store.md), aplazado). Redis Stack descartado.

### Fases

- 2.0 Observar: episodios, resultado multi-señal, paso decisivo y patrones deterministas (bucles, qué precede al fallo)
- 2.1 Descubrir: clusters (`sentence-transformers`, UMAP, HDBSCAN), contraste éxito/fallo con tests estadísticos y causa raíz
- 2.2 Destilar: lecciones con ciclo de vida (redactadas en el lado del usuario, como `propose_fix`) y borrador de arreglo por el flujo de ADR-072
- 2.3 Aplicar: lecciones aprobadas en ejecución con `{{lessons}}` en el prompt y sello en la traza
- 2.4 Medir y conectar: repetición contrafactual, reincidencia y, si hace falta, el grafo

### Deliverables Fase 2

- [x] Worker `analytics/mem` y tabla `mem_episodes` en ClickHouse (CronJob cada 10 minutos, sin LLM, con `ExperimentId` y retención de ADR-084; guía en `analytics/mem/README.md`)
- [x] Resultado multi-señal de una traza y paso decisivo (error, bucle, evaluador y feedback; pesos validados en el spike)
- [x] Patrones recurrentes: los muestra la pantalla *Learning* (no van en Overview)
- [x] Clusters y contraste éxito/fallo con significación estadística (reglas con test de Fisher y Bonferroni, agrupación de objetivos con embeddings locales dentro de la imagen; validado con los fallos sembrados del spike, ver `analytics/mem/README.md`)
- [x] Modelo de datos de lecciones en Postgres (migración 054), máquina de estados y permisos `lesson:*` — [ADR-104](adrs/governance/adr-104-mem-lessons-data-model-states-and-permissions.md). `LessonRepository` y endpoints bajo `/experiments/{id}/lessons` (proponer, editar con versión nueva, transiciones con su permiso, activar por entorno), probados contra Postgres real. *Pendiente*: las pantallas
- [ ] Ajustes: clave del proveedor LLM sellada para el worker de Mem, con límites y vista previa ([ADR-101](adrs/cybersecurity/adr-101-provider-keys-held-by-memtrace.md))
- [x] `memtrace.mem` en el SDK Python (modo sin clave guardada): `findings()`, `distill()`, `save()` (propone la lección en MemTrace) y `propose_fix()` desde un hallazgo, con el LLM del usuario; el modelo solo ve el hallazgo, nunca trazas. Con paridad en el SDK TypeScript (ADR-095)
- [x] Tarjetas de Patrones: tendencia por versión de prompt, «Proponer arreglo» (código copiable de `memtrace.mem`, solo en fallos que dependen del agente) y, en límites de peticiones y timeouts, enlace a Alertas (propuesta de interfaz aprobada el 2026-11-27)
- [x] Pantalla *Learning* (problemas, borrador con el modelo de la organización o a mano, revisar, aprobar y activar por entorno; sustituye a Patterns). Con «Comprobar Mem» (diagnóstico de requisitos). *Pendiente*: prueba de una regla en conversaciones pasadas con el agente real
- [x] `lessons.get` en los SDK Python y TypeScript, para rellenar `{{lessons}}`, con la regla usada sellada en la traza ([ADR-104](adrs/governance/adr-104-mem-lessons-data-model-states-and-permissions.md), ampliación)
- [x] Medición de efecto y reincidencia, con aviso en la campana (antes y después por regla y entorno, [ADR-104](adrs/governance/adr-104-mem-lessons-data-model-states-and-permissions.md))
- [x] Documentación de integración con agentes (`docs-site/library/mem.md`)
