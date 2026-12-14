---
id: T-20261214-remove-breakdown
status: done
phase: Dashboard UX
depends_on: T-20261214-remove-compare-agents
review: human
files:
  - dashboard/src/
  - dashboard/tests/
  - api/src/
  - api/tests/
  - docs/roadmap.md
  - docs/backlog.md
  - docs/ui-conventions.md
  - docs/adrs/prompts/adr-067-prompt-registry-immutable-versions-and-tags.md
  - docs-site/
approved_by: Marta
approved_on: 2026-12-14
fingerprint: c1f0ceb61fc4
sessions: b8224be2-76cf-49bc-9621-7e48c4a489f9
accepted_by: Marta
accepted_on: 2026-12-14
---
# Remove Analytics › Breakdown and show version figures in the prompt view

## Request
«Eliminamos breakdown del todo y ponemos esta informacion mejor estructurada en la vista del prompt». «No quiero comparar entornos y usuarios todavia».

## Clarifications
- Q: ¿Elimino todo, incluido el endpoint /breakdown de la API y el enlace de la tarjeta de coste? | A: Eliminar todo | by: Marta
- Q: ¿Dónde van las cifras de versiones? (maqueta 1) | A: «Nooo eso está mal, no estas teniendo en cuenta el diseño actual de la vista del prompt» | by: Marta
- Q: Maqueta 2, con tabla de versiones dentro de la pestaña | A: «no me gusta que cuandno ya estoy en una version tenga otra vez dentro el listado de versiones» | by: Marta
- Q: Maqueta 3: pestaña Performance, «Compare with», tarjetas, errores por día, fallos de la versión, sin tabla ni CSV | A: «me gusta!» | by: Marta
- Q: ¿Qué hago con la pestaña Changes, que repetiría cifras? | A: Solo el texto | by: Marta

- Q: La tarjeta «Where it goes» del Overview usa el endpoint de Breakdown, ¿qué hago? | A: Mantener la tarjeta | by: Marta

## Target shape
La tarjeta «Where it goes» se queda igual, sin el enlace a Breakdown. `/breakdown` se sustituye por `GET /api/v1/experiments/{id}/cost-split?groupBy=user|prompt_version|environment`, que solo devuelve el coste por grupo.

Board «139» (project/PromptRendimiento.dc.html) del artifact 6gwybELrAPkFbnt9C1XfUD.

- Vista del prompt: pestañas `Prompt · Changes · Performance · Test`. La versión se elige solo en la columna izquierda.
- Performance: «Compare with vN» y rango; tarjetas (errores, p95, coste por traza, 👍 y evaluadores) indicando si la diferencia es fiable; errores por día de las dos versiones; qué falló en la versión elegida frente a la otra; enlace a las trazas.
- Changes: solo el diff de texto entre dos versiones.
- Desaparecen: la ruta `/breakdown`, su entrada de menú, `BreakdownPage.vue`, el enlace de la tarjeta de coste, «All versions side by side», `GET /api/v1/experiments/{id}/breakdown` y su documentación.

## Decisions
- Borrado completo de Breakdown, sin comparar usuarios ni entornos.
- El endpoint de evidencia del prompt añade por versión el margen de error del 95 % y los errores por día (hoy solo los da /breakdown; se reutiliza su cálculo).
- Sin ADR nuevo: se anota la actualización en ADR-067.

## Acceptance criteria
- [x] La vista del prompt tiene la pestaña Performance como en el board 139 | evidence: contenido probado en `dashboard/tests/ui/prompts.test.ts`; Marta, preguntada si la había comprobado en el navegador, respondió «Sí, está bien»
- [x] Changes muestra solo el diff | evidence: test «puts the behaviour…» comprueba que Changes tiene el diff y no las tarjetas
- [x] No queda pantalla, enlace, endpoint ni documentación pública de Breakdown | evidence: `grep -rni breakdown` en `api/src`, `dashboard/src`, `docs-site`: solo la redirección de la ruta antigua
- [x] Typecheck y tests de `api/` y `dashboard/` y `check-md-links.py` en verde | evidence: api 1399 ok; dashboard 1032/1033, el único fallo es un timeout de `CustomChartsPanel` que ya ocurría antes y pasa ejecutado solo; md-links OK; `prompt-evidence` de integración 12/13 en un ClickHouse desechable (falla solo el precio: sin catálogo cargado)

## Assumptions
- [x] La gráfica de errores por día sigue el rango elegido y se oculta con «24 hours» | confirmed: Marta 2026-12-14
- [x] La ruta antigua `/breakdown` redirige a Prompts; `?tab=evidence` y `?tab=traces` abren Performance | confirmed: Marta 2026-12-14
- [x] El usuario (`enduser.id`, `user()` de los SDK) se sigue ingiriendo; solo se quita su pantalla | confirmed: Marta 2026-12-14
- [x] Las tarjetas ya no llevan las barritas comparativas; los evaluadores salen como tarjetas | confirmed: Marta 2026-12-14
- [x] «Compare with» de Performance es independiente del de Changes | confirmed: Marta 2026-12-14
- [x] Un fallo que no está entre los 3 principales de la otra versión se marca «not in vN's top 3» | confirmed: Marta 2026-12-14
- [x] `/cost-split` devuelve solo `{ key, costUsd }` por grupo | confirmed: Marta 2026-12-14

## Next step
`/accept` de Marta. El código ya está en main (PR #53); después, fusionar el cierre de la tarea.

## History
