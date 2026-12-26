# Plataforma

La plataforma MemTrace almacena los traces que emiten tus agentes y te permite explorarlos.

| Pieza | Qué hace |
|---|---|
| **OpenTelemetry Collector** | Recibe OTLP, agrupa en lotes con una cola persistente y escribe en ClickHouse |
| **ClickHouse** | Almacén columnar para traces, con agregaciones rápidas |
| **Query API** | Next.js. El único punto de acceso a los datos; gestiona el inicio de sesión y la autorización |
| **PostgreSQL** | Almacén de identidad: usuarios, organizaciones, experimentos y roles |
| **Dashboard** | SPA en Vue 3 que solo habla con la Query API |

## Empieza

<div class="mt-cards">
  <a class="mt-card" href="./getting-started"><span class="mt-card-tag">Empieza</span><strong>Ejecútalo en local</strong><span>Levanta todo el stack.</span></a>
  <a class="mt-card" href="./improvement-cycle"><span class="mt-card-tag">Empieza</span><strong>Ciclo de mejora</strong><span>De una mala respuesta a un arreglo desplegado en 30 minutos.</span></a>
</div>

## Observar

<div class="mt-cards">
  <a class="mt-card" href="./dashboard"><span class="mt-card-tag">Observar</span><strong>Dashboard</strong><span>Conversaciones, traces y spans.</span></a>
  <a class="mt-card" href="./sandboxes"><span class="mt-card-tag">Observar</span><strong>Sandboxes y harnesses</strong><span>Agentes de código y dónde se ejecutaron.</span></a>
</div>

## Evaluar

<div class="mt-cards">
  <a class="mt-card" href="./evaluation"><span class="mt-card-tag">Evaluar</span><strong>Datasets y evaluaciones offline</strong><span>Compara ejecuciones sobre datasets.</span></a>
  <a class="mt-card" href="./annotations"><span class="mt-card-tag">Evaluar</span><strong>Anotaciones y revisión</strong><span>Colas de revisión y etiquetas.</span></a>
</div>

## Mejorar

<div class="mt-cards">
  <a class="mt-card" href="./mem"><span class="mt-card-tag">Mejorar</span><strong>Mem</strong><span>Reglas a partir de fallos recurrentes.</span></a>
  <a class="mt-card" href="./prompts"><span class="mt-card-tag">Mejorar</span><strong>Prompts</strong><span>Versiones, playground y aprobaciones.</span></a>
</div>

## Vigilar

<div class="mt-cards">
  <a class="mt-card" href="./alerts"><span class="mt-card-tag">Vigilar</span><strong>Alertas y presupuestos</strong><span>Entérate cuando algo se dispara.</span></a>
  <a class="mt-card" href="./incidents"><span class="mt-card-tag">Vigilar</span><strong>Incidentes graves</strong><span>Ábrelos y síguelos.</span></a>
  <a class="mt-card" href="./agent-security"><span class="mt-card-tag">Vigilar</span><strong>Seguridad de agentes</strong><span>Detecciones y red team.</span></a>
  <a class="mt-card" href="./reports"><span class="mt-card-tag">Vigilar</span><strong>Informes</strong><span>Gráficos y notas, por email.</span></a>
  <a class="mt-card" href="./model-pricing"><span class="mt-card-tag">Vigilar</span><strong>Precios y calidad de modelos</strong><span>Lo que cuesta cada modelo.</span></a>
</div>

## Gobernar

<div class="mt-cards">
  <a class="mt-card" href="./assistants"><span class="mt-card-tag">Gobernar</span><strong>Catálogo de asistentes</strong><span>Entornos, chat y riesgo.</span></a>
  <a class="mt-card" href="./access-control"><span class="mt-card-tag">Gobernar</span><strong>Organizaciones y roles</strong><span>Quién puede ver y hacer qué.</span></a>
  <a class="mt-card" href="./data-protection"><span class="mt-card-tag">Gobernar</span><strong>Protección de datos</strong><span>Retención, enmascarado y auditoría.</span></a>
  <a class="mt-card" href="./deploy-setup"><span class="mt-card-tag">Gobernar</span><strong>Configurar despliegues</strong><span>Despliega y bloquea según las evaluaciones.</span></a>
  <a class="mt-card" href="./deploy-gitlab"><span class="mt-card-tag">Gobernar</span><strong>Desplegar con GitLab</strong><span>Lo mismo, desde GitLab.</span></a>
</div>

## Operar

<div class="mt-cards">
  <a class="mt-card" href="./operations"><span class="mt-card-tag">Operar</span><strong>Operación</strong><span>Helm, backups, Kafka y monitorización.</span></a>
  <a class="mt-card" href="./api"><span class="mt-card-tag">Operar</span><strong>API de consulta</strong><span>Los endpoints que usa el dashboard.</span></a>
  <a class="mt-card" href="./mcp"><span class="mt-card-tag">Operar</span><strong>Claude Code (MCP)</strong><span>Consulta MemTrace desde Claude Code.</span></a>
  <a class="mt-card" href="./architecture"><span class="mt-card-tag">Operar</span><strong>Arquitectura</strong><span>Las piezas y dónde viven los datos.</span></a>
  <a class="mt-card" href="./data-model"><span class="mt-card-tag">Operar</span><strong>Modelo de datos</strong><span>Cada tabla y por qué.</span></a>
  <a class="mt-card" href="./roles-and-permissions"><span class="mt-card-tag">Operar</span><strong>Roles y permisos</strong><span>La matriz de permisos.</span></a>
</div>
