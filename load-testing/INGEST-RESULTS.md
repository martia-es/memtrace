# Prueba de carga de ingesta: resultados

## 2026-12-14 · clúster kind local (5 CPU, 6 GB), una copia de cada pieza

`make load-ingest`. Trazas de 5 spans en lotes de 100 (OTLP/HTTP en JSON), 5 minutos por nivel, k6 en el mismo portátil y
entrando a `ingest` por `kubectl port-forward`. Un nivel se aguanta si no se pierde nada, no se rechaza ni se deja de
enviar ninguna petición y todo está en ClickHouse en menos de 60 s.

**Techo medido: 1.000 trazas/s (5.000 spans/s).** El objetivo de 10.000 queda lejos en este entorno.

| Trazas/s | Spans enviados | Perdidos | Retraso | p95 petición | CPU máx. ClickHouse / ingest (núcleos) | Aguanta |
|---|---|---|---|---|---|---|
| 100 | 150.000 | 0 | 0 s | 272 ms | 0,61 / 0,05 | sí |
| 250 | 375.500 | 0 | 0 s | 54 ms | 0,91 / 0,04 | sí |
| 500 | 750.000 | 0 | 1 s | 30 ms | 0,74 / 0,03 | sí |
| 1.000 | 1.500.500 | 0 | 1 s | 151 ms | 3,06 / 0,20 | sí |
| 2.000 (pasada 1) | 2.952.000 | 0 | 10 s | 377 ms | 2,68 / 0,33 | no: 96 peticiones sin enviar |
| 2.000 (pasada 2) | 293.500 | 0 | 0 s | 7.095 ms | 1,12 / 0,50 | no: `ingest` se reinició, 5.360 peticiones fallidas |

«Perdidos» cuenta solo lo que `ingest` aceptó: todo ello llegó a ClickHouse. Las peticiones fallidas no se aceptaron; un
SDK las reintenta, k6 no.

## Qué se satura primero

En la pasada 2, `ingest` llegó a su límite de CPU (500m en `k8s/55-ingest.yaml`), dejó de contestar a las sondas y
Kubernetes lo reinició. La causa es una lectura de esos datos, no algo aislado con una prueba aparte.

## Cuánto fiarse

- Las dos pasadas a 2.000 no coinciden. La segunda empezó directamente en ese nivel y con 300 usuarios virtuales de k6
  reservados (la primera, 50), así que no son idénticas.
- Se envía JSON. Los SDK envían protobuf, que `ingest` procesa de otra forma: su techo real puede ser distinto.
- `port-forward` y k6 comparten máquina con el clúster: las cifras son un suelo.

## Siguiente paso

Una tarea aparte: subir el límite de CPU de `ingest` (o poner dos copias) y repetir desde 1.000, con protobuf si se puede.
