---
id: T-20261225-chart-board
status: in_progress
phase: Fase 1 (backlog F12)
review: human
files:
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - docs-site/platform/dashboard.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-25
fingerprint: b2be4bbccbf4
sessions: c6b7062b-0148-4ab8-9c18-ab2aa56141aa
---
# Tablero de tarjetas en Custom charts

## Request
"Vamos al tablero de tarjetas" … "ook, hazlo" (Marta, 2026-12-25). Backlog F12.

## Clarifications
- Q: ¿Qué representa cada tarjeta? | A: Las tres (conversaciones, pasos y sandboxes) | by: Marta
- Q: ¿Por qué campo se forman las columnas? | A: El que tú elijas | by: Marta
- Q: ¿Dónde tiene que funcionar? | A: Solo Custom charts | by: Marta
- Q: Columnas con miles de tarjetas, ¿qué se muestra? | A: Con «ver más» | by: Marta
- Q: ¿Vale la propuesta 164 del canvas (controles, columnas y campos de la tarjeta)? | A: si | by: Marta

- Q: El constructor de gráficas solo existe dentro de Informes, ¿dónde va el tablero? | A: Bloque en Informes | by: Marta

## Target shape
Propuesta 164 en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD
```
Tarjetas de: [Conversaciones] Pasos Sandboxes · Columnas por: [Estado] · En la tarjeta: [Duración, Coste, Modelo]
| OK (128)      | Error (9)     |
| tarjeta ×20   | tarjeta ×9    |
| Ver más       |               |
```
Pulsar una tarjeta abre su detalle. Es un bloque de gráfica dentro de un Informe; el correo del informe muestra solo el total por columna. Sin alertas.

## Decisions
- Tipo de gráfica `board` sobre las gráficas guardadas existentes; las tarjetas son un listado, no una agregación.

## Acceptance criteria
- [ ] Se puede crear, guardar y reabrir un tablero de conversaciones, pasos o sandboxes.
- [ ] Las columnas salen del campo elegido; cada una muestra 20 tarjetas, su total y «Ver más».
- [ ] El tablero se añade a un informe como bloque; su correo muestra el total por columna.
- [ ] Las alertas y los bloques de cifra (KPI) no ofrecen tableros.

## Assumptions
- [ ] Como máximo 8 columnas; el resto va a «Otros».

## Next step
Esperar `/approve` de la definición actualizada e implementar.

## History
- 2026-12-25 creada en `.worktrees/chart-board`, rama `feat/chart-board`.
