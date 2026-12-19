---
id: T-20261219-mem-outcome-signal
status: done
phase: Mem (2.0 Observar, resultado del episodio)
review: human
files:
  - analytics/mem/mem/episode.py
  - analytics/mem/mem/discovery_store.py
  - analytics/mem/tests/test_episode.py
  - analytics/mem/tests/test_discovery.py
  - analytics/mem/README.md
  - docs-site/library/mem.md
approved_by: Marta
approved_on: 2026-12-19
fingerprint: f153bcbbfd0f
sessions: 2c8468fc-feea-4e48-bcf4-d9f603588e47
accepted_by: Marta
accepted_on: 2026-12-19
---
# Resultado del episodio: «sin información» y nota del propio agente

## Request
Marta: "Entonces la parte de observar tenemos que mejorarla para que funcione mejor no?" y, tras ver las dos mejoras (añadir «sin información» y poder recibir la nota del agente): "Si", preparar la tarea con las dos juntas.

Problema visto (2026-12-19): Mem marca un episodio como `ok` cuando **no ve ninguna señal de fallo** (error, bucle, evaluador, 👎). En 100 trazas de benchmark marcó 98 como `ok` y 2 como `failed`, cuando el fallo real va del 8 % al 75 % según el benchmark. Esos `ok` entran en Descubrir como «éxitos» y contaminan las reglas. Con el resultado real (copiado a mano de `dataset.success`) Descubrir encontró 21 reglas verificadas.

## Clarifications
- Q: ¿Cómo debe contar «sin información» para Descubrir? | A: Se excluyen (Recomendado): Descubrir solo compara fallos contra episodios con éxito confirmado | by: Marta
- Q: ¿Cómo envía el agente su propia nota? | A: Solo atributo (Recomendado): `memtrace.outcome` en el span raíz, sin cambios en los SDK | by: Marta
- Q: ¿Qué pasa cuando la nota del agente contradice a Mem (agente dice `success` pero hay error, bucle o 👎)? | A: Hay que marcarlo para que un humano decida | by: Marta
- Q: ¿Qué hacemos con los episodios ya guardados? | A: Recalcular con versión 3 (Recomendado) | by: Marta
- Q: ¿Una tarea con las dos mejoras («sin información» y nota del agente)? | A: Si | by: Marta

## Target shape
Resultado de un episodio (`Outcome` en `mem_episodes`, sin migración: la columna ya es texto):

| Situación de la traza | Antes | Después |
|---|---|---|
| El agente envía `memtrace.outcome=failure` | `ok` si no había más señales | `failed` (reason `agent_outcome`) |
| El agente envía `memtrace.outcome=success` y nadie la contradice | `ok` | `ok` (reason `agent_outcome`) |
| El agente dice `success` pero hay error, bucle, evaluador que falla o 👎 | `ok` o `failed` | `suspect` (reason `outcome_conflict`): decide una persona |
| El agente dice `failure` pero hay evidencia positiva (👍 o evaluador que pasa) | `failed` | `suspect` (reason `outcome_conflict`) |
| Error, bucle, evaluador o 👎 sin nota del agente | `failed`/`suspect` | igual que antes |
| 👍 o evaluador que pasa, sin fallo | `ok` | `ok` (hay evidencia positiva) |
| **Ninguna señal** (ni error, ni bucle, ni evaluador, ni 👍/👎, ni nota) | `ok` | **`unknown`** |

Descubrir (`discovery_store.py`): al leer episodios solo usa los que tienen resultado claro, es decir `Outcome IN ('ok','failed')`, y los `suspect` con `outcome_conflict` y los `unknown` quedan fuera (no cuentan como éxito ni como fallo). El umbral de episodios mínimos por agente (200) se cuenta sobre los que sí entran.

Atributo nuevo del contrato, documentado en `docs-site/library/mem.md`:

```python
# En el span raíz de la traza (cualquier lenguaje, vía OTLP)
span.set_attribute("memtrace.outcome", "success")   # o "failure"
```

Otros valores se ignoran. El atributo no se guarda en `Attributes` del episodio (sería una fuga del resultado hacia las reglas de Descubrir).

`EPISODE_VERSION` pasa de 2 a 3; el worker recalcula los episodios antiguos al ver la versión nueva.

## Decisions
- Resultado `unknown` nuevo, junto a `ok`/`failed`/`suspect` (la columna es `LowCardinality(String)` con índice `set(4)`: 4 valores caben, sin migración) — clarification 1 y 5.
- La nota del agente se lee del span raíz como el resto de atributos, y se calcula en `episode.py` antes de aplicar los pesos; no se toca ningún SDK — clarification 2.
- Los episodios con nota del agente contradictoria no se resuelven solos: quedan `suspect` con la razón `outcome_conflict` — clarification 3. La pantalla o cola para que una persona los revise queda fuera de esta tarea (pendiente en `docs/backlog.md`).
- Subir `EPISODE_VERSION` a 3 para recalcular — clarification 4.
- Los `suspect` que ya existían (valor entre 0,3 y 0,6, sin conflicto de nota) siguen contando como «no fallo» en Descubrir, igual que hoy.

## Acceptance criteria
- [x] Una traza sin ninguna señal da `outcome = "unknown"` y `value = 0.0` | evidence: `test_ok_episode_has_goal_answer_and_ordered_steps` (pytest analytics/mem: 44 passed)
- [x] `memtrace.outcome=failure` en el span raíz da `failed`; `success` sin contradicción da `ok`; ambos con la razón `agent_outcome` | evidence: `test_agent_note_failure_fails_the_episode`, `test_agent_note_success_is_ok_and_ignores_case_and_spaces`
- [x] Nota del agente contradicha por error, bucle, evaluador, 👎 o 👍 da `suspect` con la razón `outcome_conflict` | evidence: `test_agent_note_contradicted_by_other_signals_goes_to_a_person` (5 casos)
- [x] `memtrace.outcome` no aparece en `Attributes` del episodio y un valor distinto de `success`/`failure` se ignora | evidence: `test_agent_note_is_not_stored_as_an_attribute`, `test_invalid_agent_note_is_ignored`
- [x] Descubrir no cuenta `unknown` ni `suspect`+`outcome_conflict` ni como éxito ni como fallo, y el mínimo de episodios por agente se cuenta sobre los demás | evidence: `test_discovery_reads_only_episodes_with_a_clear_outcome` (las dos consultas de `discovery_store.py` filtran por resultado claro)
- [x] `EPISODE_VERSION = 3`; probado en el clúster en solo lectura que los episodios de `weather-assistant` recalculados con las reglas nuevas solo cambian de `ok` a `unknown` cuando no tenían señal | evidence: 150 episodios reales (weather-assistant y load-gate) releídos con `api_reader` y recalculados: 134 `ok`→`unknown`, 16 `failed`→`failed`, ninguno distinto ni con señal escondida
- [x] Tests de `analytics/mem` en verde y guía de `docs-site/library/mem.md` con el atributo | evidence: 44 passed; sección «Tell Mem how a run ended» en docs-site y «Resultado del episodio» en `analytics/mem/README.md`; `check-md-links.py` OK

## Assumptions
- [x] La nota del agente se busca solo en el span raíz (el que no tiene padre), no en spans hijos | confirmed: Marta 2026-12-19
- [x] Un valor de `memtrace.outcome` se compara sin distinguir mayúsculas (`Success`, `FAILURE`) | confirmed: Marta 2026-12-19
- [x] La conmutación a `unknown` también afecta a los episodios de `load-gate-*` (sin señal): es el resultado esperado | confirmed: Marta 2026-12-19
- [x] La pantalla o cola de revisión humana de los conflictos queda fuera de esta tarea; `docs/backlog.md` no está en `files`, así que el pendiente se anota en `analytics/mem/README.md` (sección «Resultado del episodio») y se pasa al backlog en otra tarea | confirmed: Marta 2026-12-19

## Next step
Marta valida con el plan de pruebas; después `/confirm` y `/accept`, y fusionar a main. Desplegar con `make images` para que el CronJob use las reglas nuevas y recalcule el histórico.

## History
- 2026-12-19: definición creada tras las respuestas de Marta.
- 2026-12-19: implementado en `episode.py` y `discovery_store.py`, con tests y documentación; verificado en solo lectura con 150 episodios reales.
