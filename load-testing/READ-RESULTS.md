# Prueba de carga de lectura: resultados

## 2026-12-12 · 1.000.000 trazas (4.000.000 spans), clúster kind local (5 CPU, 6 GB)

No se pudo medir el p95 por nivel: ClickHouse se quedó sin memoria (`OOMKilled`) dos veces, con la rampa de 10 usuarios y
con la de 1 a 8, y arrastró al resto del nodo (carga media > 100).

Memoria máxima por consulta (`system.query_log`): lista de conversaciones 2,16 GiB (lee 1,45 GiB); consultas del overview
entre 180 y 750 MiB cada una, lanzadas en paralelo. ClickHouse no tiene tope de memoria.

Causas y orden de arreglo:
1. La lista de conversaciones calcula sus cifras recorriendo un año entero; falta además un tope de memoria.
2. Tokens y modelo viven en el mapa `SpanAttributes`, junto a los prompts.
3. El overview agrega los spans en bruto en cada petición.

Aparte: el dashboard refresca cada 5 s por defecto, no cada 30 (el escenario usa 30).

## 2026-12-13 · mismos datos, con las consultas de conversación arregladas y el tope de memoria (1 GB / 3 GB)

Se para con **1 usuario**: cuando ese usuario mira un rango largo, el overview lanza varias consultas en paralelo de
640-760 MiB cada una (leen ~500 MiB de `SpanAttributes`), entre todas pasan de 3 GB y ClickHouse rechaza dos.

| Pasada | Usuarios | p95 | Errores | Más lentas (p95) | ClickHouse |
|---|---|---|---|---|---|
| 1 | 1 | 573 ms | 0 % | errors 787, overview 658, conversations 485 ms | sin reinicios |
| 2 | 1 | 2615 ms | 2,38 % | overview 2960, conversations 2593, errors 2020 ms | sin reinicios |

La diferencia entre pasadas es el rango que toca al azar (70 % 1 h, 30 % de 24 h a 30 días): con tan pocas peticiones
el p95 no es estable. No hay curva de usuarios ni estimación para 20.000. La API casi no trabaja (0,01 núcleos).

Lo que ya no pasa: ClickHouse no se reinicia y el nodo aguanta.

Siguiente arreglo: causas 2 y 3 de arriba (tokens y modelo en columnas propias; totales precalculados para el overview).

Aparte: cargando en lotes de 25.000 trazas, el tope de 3 GB rechazó inserciones al coincidir con la compactación
interna; con lotes de 10.000 cargó entero.

## 2026-12-13 · mismos datos, con tokens y coste guardados en el span y los totales por hora (ADR-106)

Primera pasada con curva. El p95 pasa de 500 ms con **4 usuarios**; sin errores ni reinicios.

| Usuarios | p95 | Errores | Más lentas (p95) | API | ClickHouse |
|---|---|---|---|---|---|
| 1 | 153 ms | 0 % | overview 235 ms | 0,01 núcleos | 0,19 núcleos |
| 2 | 461 ms | 0 % | errors 604, overview 527 ms | 0,01 núcleos | 0,15 núcleos |
| 4 | 558 ms | 0 % | errors 833, conversations 748 ms | 0,01 núcleos | 0,2 núcleos |

Cada consulta por separado tarda como mucho 254 ms (`system.query_log`) y usa menos de 110 MiB: el tiempo se va esperando
turno. Cada copia de la API lanza como mucho **3 consultas a la vez** para todos sus usuarios
(`CLICKHOUSE_MAX_CONCURRENT_QUERIES`, sin fijar en `k8s/`), y una sola pantalla lanza bastantes más.

Con 150 s y tan pocos usuarios el p95 es orientativo. No se estima la cifra para 20.000: con este tope saldrían miles de
copias y mediría el tope, no la capacidad. Siguiente paso: subir el tope (vigilando la memoria de ClickHouse) y repetir.

## 2026-12-13 · tope de consultas paralelas por copia de la API (con calentamiento, un nivel por ejecución)

| Tope | 10 usuarios | 25 | 50 | 100 |
|---|---|---|---|---|
| 3 (hoy) | 512 ms | 433 ms | 638 ms | 4718 ms (0 % errores, memoria ClickHouse 2,2 GiB) |
| 8 | 3219 ms, 48 % errores | 1635 ms | 336 ms, 62 % errores | el clúster dejó de responder |
| 16 y 32 | sin medir | | | |

Con 8 los datos no sirven: fallan también llamadas que no tocan ClickHouse (`me`, `experiments`), ClickHouse no
registra errores y el nodo kind (6 GB, 5,6 GB ocupados) quedó `NotReady`. No se puede decir si subir el tope ayuda.
Esto corrige la pasada anterior: con 3, la API aguanta unos 25 usuarios, no 2. Para comparar topes hace falta un entorno
con más memoria. El tope sigue en 3.

## 2026-12-13 · tope 4 frente a 3, seguidos y en las mismas condiciones

| Tope | 10 usuarios | 25 | 50 | Errores a 50 | Memoria ClickHouse máx |
|---|---|---|---|---|---|
| 4 | 287 ms | 636 ms | 1033 ms | 0 % | 2,1 GiB |
| 3 | 413 ms | 623 ms | 2169 ms | 0,16 % (2 por memoria) | 3,0 GiB |

El 4 no sale peor. La diferencia a 50 usuarios no es concluyente: con 3 ya se habían medido 638 ms en otra pasada.
No se probó con 100 para no volver a colgar el clúster.

## Cierre (2026-12-14)

Lo medido llega hasta 50 usuarios con el tope de 4 consultas por copia de la API: p95 de 1033 ms y 0 % de errores (con
25, 636 ms). No se estima la cifra para 20.000: las pasadas varían mucho entre sí, con 100 usuarios el clúster kind
(6 GB) deja de responder y extrapolar desde ahí mediría el portátil, no MemTrace. Para saberlo hace falta un entorno con
más memoria y el generador fuera de él.

## 2026-12-18 · caché compartida y single-flight (ADR-109), en un stack aislado

No se midió en el clúster de desarrollo (en uso) sino en contenedores propios, con `isolated_read_bench.py`: ClickHouse con
tope de 2,1 GiB, Redis y Postgres, y la API de esta rama en el Mac. **100.000 trazas (400.000 spans)**: con más, el ClickHouse
de 2,1 GiB se quedó sin memoria al cargar (falló sobre las 137.000). Mismos datos, mismo escenario (`read_load.js`, refresco
cada 5 s) y 150 s con 100 usuarios, sin caché (`READ_CACHE=off`) y con ella (Redis):

| | Usuarios | req/s | p50 | p95 | Errores |
|---|---|---|---|---|---|
| Sin caché | 100 | 58,3 | 27 ms | 908 ms | 0 % |
| Con caché | 100 | 63,9 | 13 ms | 122 ms | 0 % |

El p95 baja 7,4 veces. No es comparable con la prueba de 1.000.000 de trazas (p95 4718 ms con 100 usuarios): con un décimo de los datos y sin el feed SSE (fase B). Una primera pasada dio 65 % de errores (la API no
podía autenticarse en el ClickHouse de prueba) y se descartó; el script ahora aborta si alguna llamada no devuelve 200.
