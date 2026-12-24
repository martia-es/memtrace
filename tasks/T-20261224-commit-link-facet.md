---
id: T-20261224-commit-link-facet
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/ConversationFacets.vue
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/tests/ui/
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: a53397217c15
sessions: 0315ddbf-eb92-4944-b925-d3ee2433becc
accepted_by: Marta
accepted_on: 2026-12-24
---
# Enlace al commit en el filtro «Code version»

## Request
«el code version (en todos los sitios donde aparezca) podria ser un enlace al repo con ese commit en concreto?»

## Clarifications
- Q: Ya es enlace (con Repository URL configurada) en Runs, detalle de run, panel de conversación y despliegue. El filtro de Conversations no. ¿Cómo lo pongo ahí? | A: Icono al lado (Recomendado) | by: Marta

## Target shape
```
Code version
☐ e02436a ↗   29     ← la casilla filtra; ↗ abre el commit en otra pestaña
☐ 6b6bbc9 ↗   13
```
Sin Repository URL no hay ↗ y el filtro queda como hoy.

## Decisions
- El enlace usa `commitUrl` (GitHub/GitLab/Bitbucket), igual que `CommitLink`.
- El resto de sitios (lista de trazas, panel, Runs, detalle de run, despliegues) ya enlaza y no se toca.

## Acceptance criteria
- [x] Con repo configurado, cada versión del filtro tiene ↗ al commit correcto | evidence: test «links each version to its commit…» en `revision-filter.test.ts` (href esperado) y `commitUrl` cubierto en `commit-link.test.ts`; no probado en navegador
- [x] Pulsar ↗ no marca la casilla | evidence: mismo test, no se emite `update:version`
- [x] Sin repo, no aparece ↗ | evidence: mismo test, la versión sin `href` no tiene enlace
- [x] `npm run typecheck`, `npm test` y `npm run build` en dashboard pasan | evidence: typecheck y build sin errores; test 1221/1222, el fallo fue un timeout de `CustomChartsPanel` que pasa solo (4/4)

## Assumptions
- [x] Los atributos crudos `vcs.*` del detalle de un span se quedan como texto | confirmed: Marta 2026-12-24

## Next step
Marta prueba en el navegador y da `/confirm` y `/accept`; después, fusión a main.

## History
