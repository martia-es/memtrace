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
