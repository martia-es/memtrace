---
id: T-20261224-learning-screen
status: done
phase: Fase 2 (Mem)
review: human
files:
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - docs/roadmap.md
  - docs/backlog.md
  - docs/adrs/governance/adr-104-mem-lessons-data-model-states-and-permissions.md
  - docs/adrs/cybersecurity/adr-101-provider-keys-held-by-memtrace.md
  - docs/adrs/README.md
  - docs-site/
approved_by: Marta
approved_on: 2026-12-24
fingerprint: c6f8bb92ee4e
sessions: 3d5fc439-4937-4d0c-9a54-c1a0015468b3
accepted_by: Marta
accepted_on: 2026-12-24
---
# Pantalla Learning (primera versión)

## Request
«Haz el 1» (pantalla *Learning* para revisar, aprobar y activar lecciones) y «Todo ok» a las pantallas propuestas.

## Clarifications
- Q: ¿Se aprueban las pantallas del canvas (MemG1Home, MemG2Problema, MemF2Aprobar, MemF3EnUso), ocultando los datos que aún no existen y dejando «Comprobar Mem» para más adelante? | A: «Todo ok» | by: Marta
- Q: ¿Qué hace «Suggest a rule» si MemTrace no guarda clave de LLM? | A: «La que ya tenemos en las settings de una organización» | by: Marta
- Q: ¿Qué pasa con la pantalla de patrones de Mem? | A: Learning la sustituye | by: Marta
- Q: ¿Quién puede poner una regla en producción? | A: Quien pueda aprobar | by: Marta

## Target shape
```
Learning (sustituye a Patterns en el menú)
├─ Inicio:    Esperando tu revisión · Problemas encontrados · Reglas en uso
├─ Problema:  qué falla, ejemplos, [Sugerir regla]  → borrador editable → guardar
├─ Aprobar:   texto de la regla + entorno donde empieza (diálogo)
└─ Regla:     texto, cuándo aplica, entornos, historial, pausar, retirar
```
- API nueva: `POST /api/v1/experiments/{id}/lessons/draft` (cuerpo: id del hallazgo). Redacta con el modelo de IA de la organización (ADR-111) y no guarda nada. Pide `lesson:review`.
- Sin modelo configurado: se escribe la regla a mano y se enlaza a Ajustes.
- `/overview/patterns` redirige a Learning.

## Decisions
- Se reutiliza `organization_llm_settings` y el puerto `LlmClient`; no se guarda ninguna clave nueva. ADR-101 se amplía para decir que ADR-111 lo sustituye en el guardado de la clave.
- Al modelo solo va el hallazgo (causa, regla, cifras, paso y error); nunca trazas completas.
- Todo con componentes martia a través de `ui/components/`.

## Acceptance criteria
- [x] Desde un problema se obtiene un borrador, se edita y queda como lección propuesta | evidence: `learning.test.ts` y `lesson-draft.test.ts` en verde; Marta, en el navegador: «Probada, todo bien»
- [x] Sin modelo de IA se puede escribir la regla a mano | evidence: `learning.test.ts` en verde; prueba de Marta en el navegador
- [x] Aprobar y activar en un entorno, pausar y retirar funcionan según permisos | evidence: aprobar y apagar en `learning.test.ts`; pausar y retirar en la prueba de Marta
- [x] `business` puede revisar pero no aprobar ni activar | evidence: `learning.test.ts` en verde; la API ya lo exige por permiso
- [x] `/overview/patterns` lleva a Learning | evidence: prueba de Marta en el navegador
- [x] `typecheck` y tests de `api/` y `dashboard/` en verde, y probado en el navegador | evidence: typecheck en verde, api 1586 pasan (287 omitidos), dashboard 1244 pasan; probado por Marta

## Assumptions
- [x] «Aprobar» encadena revisada y aprobada en un solo clic para quien tiene ambos permisos | confirmed: Marta 2026-12-24
- [x] La pantalla avisa de que las reglas aún no llegan al agente hasta que el SDK tenga `{{lessons}}` | confirmed: Marta 2026-12-24
- [x] Se omiten la prueba en conversaciones pasadas, el efecto de cada regla y «Comprobar Mem» | confirmed: Marta 2026-12-24
- [x] Lo que hoy ofrece Patterns (tendencia por versión de prompt, «proponer arreglo», enlace a Alertas) se conserva en el detalle del problema | confirmed: Marta 2026-12-24
- [x] Desaparecen las cuatro cifras de Patterns (episodios, fallidos, sin explicar, grupos); queda el total de conversaciones | confirmed: Marta 2026-12-24
- [x] El inicio tiene además un botón «Nueva regla» para escribir reglas sin problema detectado | confirmed: Marta 2026-12-24
- [x] Cada borrador queda en la auditoría como `lesson.draft` | confirmed: Marta 2026-12-24

## Next step
Desplegado en local desde `feat/learning-screen`; falta la prueba de Marta en el navegador.

## History
