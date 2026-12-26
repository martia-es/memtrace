# Plataforma

La plataforma MemTrace almacena los traces que emiten tus agentes y te permite explorarlos.

| Pieza | Qué hace |
|---|---|
| **OpenTelemetry Collector** | Recibe OTLP, agrupa en lotes con una cola persistente y escribe en ClickHouse |
| **ClickHouse** | Almacén columnar para traces, con agregaciones rápidas |
| **Query API** | Next.js. El único punto de acceso a los datos; gestiona el inicio de sesión y la autorización |
| **PostgreSQL** | Almacén de identidad: usuarios, organizaciones, experimentos y roles |
| **Dashboard** | SPA en Vue 3 que solo habla con la Query API |

<div class="mt-cards">
  <a class="mt-card" href="./getting-started"><span class="mt-card-tag">Empieza</span><strong>Ejecútalo en local</strong><span>Levanta todo el stack con Docker.</span></a>
  <a class="mt-card" href="./improvement-cycle"><span class="mt-card-tag">Empieza</span><strong>Ciclo de mejora</strong><span>De una mala respuesta a un arreglo desplegado en 30 minutos.</span></a>
  <a class="mt-card" href="./dashboard"><span class="mt-card-tag">Explora</span><strong>Dashboard</strong><span>Conversaciones, traces y spans.</span></a>
  <a class="mt-card" href="./access-control"><span class="mt-card-tag">Acceso</span><strong>Organizaciones y roles</strong><span>Quién puede ver y hacer qué.</span></a>
  <a class="mt-card" href="./evaluation"><span class="mt-card-tag">Calidad</span><strong>Datasets y evaluaciones offline</strong><span>Compara experimentos sobre datasets.</span></a>
  <a class="mt-card" href="./agent-security"><span class="mt-card-tag">Calidad</span><strong>Seguridad de agentes</strong><span>Detecciones en producción y resultados de red team.</span></a>
  <a class="mt-card" href="./annotations"><span class="mt-card-tag">Calidad</span><strong>Anotaciones y revisión</strong><span>Colas de revisión y etiquetas.</span></a>
  <a class="mt-card" href="./api"><span class="mt-card-tag">Referencia</span><strong>Query API</strong><span>Los endpoints HTTP que hay detrás del dashboard.</span></a>
  <a class="mt-card" href="./data-model"><span class="mt-card-tag">Referencia</span><strong>Modelo de datos</strong><span>Cada tabla, cómo se relacionan y por qué.</span></a>
  <a class="mt-card" href="./roles-and-permissions"><span class="mt-card-tag">Referencia</span><strong>Roles y permisos</strong><span>La matriz de permisos y un simulador.</span></a>
</div>
