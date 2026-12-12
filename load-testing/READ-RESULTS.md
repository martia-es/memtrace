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
