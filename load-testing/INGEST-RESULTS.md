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

## 2026-12-14 · 1 copia de `ingest` frente a 2 (mismo portátil)

`make load-ingest COPIES=1` y `COPIES=2`: 1.000 y 2.000 trazas/s, dos pasadas de 5 minutos, borrando las trazas entre
pasadas y con un `port-forward` por copia (con 2, cada una recibió la mitad). La CPU por copia sigue en 500m.

| Copias | Trazas/s | Pasada | Perdidos | Peticiones fallidas | Retraso | p95 petición | Reinicios | Aguanta |
|---|---|---|---|---|---|---|---|---|
| 1 | 1.000 | 1 | 0 | 0 | 1 s | 86 ms | ninguno | sí |
| 1 | 1.000 | 2 | 0 | 0 | 2 s | 95 ms | ninguno | sí |
| 1 | 2.000 | 1 | 0 | 1.485 | 1 s | 8.262 ms | `ingest` | no |
| 1 | 2.000 | 2 | 0 | 4.948 | 0 s | 6.286 ms | `ingest` | no |
| 2 | 1.000 | 1 | 0 | 0 | 0 s | 150 ms | ninguno | sí |
| 2 | 1.000 | 2 | 0 | 0 | 3 s | 960 ms | ninguno | sí |
| 2 | 2.000 | 1 | 0 | 0 | 256 s | 2.860 ms | Collector escritor (`OOMKilled`, 1 GiB) | no |
| 2 | 2.000 | 2 | 0 | 1 | 28 s | 3.651 ms | ninguno | no |

Con 2 copias `ingest` deja de caerse a 2.000 trazas/s (de miles de peticiones fallidas a 0 y 1), pero el nivel sigue sin
aguantarse: el techo estricto es 1.000 con 1 y con 2 copias. Lo siguiente en fallar fue una vez la memoria del Collector
escritor. ClickHouse no pasó de 1,8 núcleos en estas pasadas.

Descartada: una primera tanda con 1 copia en la que se atascó el nodo entero (fallaron las sondas de todos los pods y se
reiniciaron ClickHouse, los Collectors, Postgres y la API), con el portátil muy cargado. Ni 1.000 se aguantó. No se sabe la
causa; por eso se repitió. Da idea de cuánto varían las cifras en este entorno.

