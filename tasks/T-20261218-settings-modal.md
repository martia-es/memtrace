---
id: T-20261218-settings-modal
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/components/SettingsModal.vue
  - dashboard/src/ui/components/admin/
  - dashboard/src/ui/composables/useSettingsModal.ts
  - dashboard/src/ui/composables/useSettingsSections.ts
  - dashboard/src/ui/composables/useSettingsNav.ts
  - dashboard/src/ui/layouts/MainLayout.vue
  - dashboard/src/ui/router.ts
  - dashboard/src/ui/pages/admin/
  - dashboard/src/ui/pages/PartnerClientsPage.vue
  - dashboard/src/ui/pages/StartPage.vue
  - dashboard/src/ui/pages/AssistantDetailPage.vue
  - dashboard/src/ui/pages/AssistantsPage.vue
  - dashboard/src/ui/i18n/
  - dashboard/tests/ui/
  - docs/ui-conventions.md
  - docs-site/platform/access-control.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 000018de18ce
sessions: 0b729ca3-af94-4a2a-8b7f-72aeb3ee3552
accepted_by: Marta
accepted_on: 2026-12-18
---
# Settings as a modal (LangSmith-style)

## Request
"Me gustaría cambiar toda la parte de settings a algo similar a esto que hace LangSmith": un modal con menú lateral agrupado a la izquierda y el contenido a la derecha. Propuesta de UI: pantalla 150 del artifact de propuestas (https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD).

## Clarifications
- Q: ¿Cómo se abre Settings (modal, página con menú interno, o como está)? | A: Modal sobre la app (como LangSmith) | by: Marta
- Q: ¿Qué entra en el mismo Settings (organización y experimento)? | A: Todo junto con un selector arriba | by: Marta
- Q: ¿Qué pasa con la pantalla Organizations (Clients, All members, New organization)? | A: Pasa a ser el selector del modal | by: Marta
- Q: ¿Propuesta en el artifact antes de implementar? | A: Sí, mock en el artifact primero; añadido el desplegable de organizaciones a petición suya ("Si") | by: Marta
- Q: ¿Qué pasa con las rutas actuales /admin, /admin/organizations/:id, /admin/experiments/:id, /admin/members, /clients? | A: Se eliminan | by: Marta
- Q: Al cerrar el modal con la X, ¿a dónde se vuelve? | A: A la página desde donde lo abriste | by: Marta
- Q: ¿Qué se queda fuera (contenido de las secciones, facturación, «Personal»)? | A: Solo el contenedor: se reutilizan los paneles actuales dentro del modal | by: Marta

## Target shape
Un modal de 1180x800 sobre la app atenuada (mock 150 del artifact):

```
┌ buscador (⌘K) ─┬──────────────────────────────────────┐
│ [selector]     │ Título de la sección             [X] │
│ GRUPO          │ frase de ayuda                       │
│  · sección     │ contenido (el panel actual)          │
│  · sección     │                                      │
│ usuario        │                                      │
└────────────────┴──────────────────────────────────────┘
```

- Selector de ámbito: lista cada organización con sus experimentos debajo, más «New organization», «Clients» y «All members». Elegir una organización muestra sus secciones (Experiments, Members, Approvals, Risk & retention, Data protection, Partners, Identity, Appearance); elegir un experimento muestra las suyas (Connect, API keys, Members, Score configs, Approvals, Export).
- El botón «Settings» del sidebar abre el modal; el sidebar principal deja de cambiar a «Organization settings».
- La sección activa viaja en la URL (`?settings=<ámbito>:<sección>`) para poder compartirla; cerrar quita el parámetro y deja al usuario en la página de debajo.
- Las rutas `/admin*` y `/clients` desaparecen; los enlaces internos (ficha del agente, catálogo de asistentes, etc.) abren el modal en la sección que toca.
- `useSettingsNav` (menú contextual en el sidebar) se sustituye por el estado del modal.

## Decisions
- Modal y no página: respuesta de Marta (clarificación 1). Un solo Settings con selector de ámbito (clarificación 2).
- `Organizations` pasa a ser el selector (clarificación 3); su contenido (tarjetas de experimentos) queda como sección «Experiments» de la organización.
- Sin rutas `/admin*` (clarificación 5), pero la sección activa sigue en la URL con un parámetro de consulta para no perder la capacidad de enlazar.
- Se reutilizan los paneles de `components/admin/` sin cambiar su contenido (clarificación 7).
- Se usa el componente `Modal` existente (acepta `full`/`fixed`) y los de `@martia_es/*`; sin estilos propios si ya hay componente.

## Acceptance criteria
- [x] «Settings» del sidebar abre el modal con el menú agrupado a la izquierda y el contenido a la derecha | evidence: `admin-pages.test.ts` (menú agrupado, sección activa); `npm test` 1151 pasan. No visto en navegador: la extensión de Chrome no estaba conectada y el cluster local no tiene API
- [x] El selector cambia entre organizaciones y experimentos y el menú muestra las secciones de cada ámbito | evidence: `admin-pages.test.ts` «choosing an experiment in the selector…»
- [x] «New organization», «Clients» y «All members» son accesibles desde el selector | evidence: test del selector (lista las tres entradas) y `partners.test.ts` (Clients dentro del modal); el alta de organización solo se prueba en el caso sin organizaciones
- [x] Cada sección muestra el mismo contenido y respeta los mismos permisos que antes | evidence: `data-protection.test.ts`, `partners.test.ts` y `admin-pages.test.ts` (los casos de permisos de antes, ahora sobre el modal)
- [x] La sección activa va en la URL y un enlace directo abre el modal ahí; la X cierra y vuelve a la página anterior | evidence: tests «unknown section falls back», «close removes only the settings parameter» e ida y vuelta de `parseSettingsTarget`. El `router.back()` tras abrir desde la app no tiene test
- [x] Las rutas `/admin*` y `/clients` ya no existen y ningún enlace interno apunta a ellas | evidence: `grep` de `admin-organization|admin-experiment|partner-clients|name: 'admin'` en `dashboard/src` sin resultados; los enlaces de `AssistantsPage`/`AssistantDetailPage` están cubiertos en `risk-classification.test.ts`
- [x] `npm run typecheck`, `npm test` y `npm run build` en `dashboard/` pasan | evidence: typecheck limpio, 128 ficheros / 1151 tests, build ok
- [x] `docs/ui-conventions.md` y `docs-site/platform/access-control.md` describen el nuevo Settings | evidence: sección «Where to manage it» y rutas actualizadas; `check-md-links.py` solo falla en `adr-108` (ya fallaba, no es de esta tarea)

## Assumptions
- [x] Parámetro de URL `?settings=org:<id>[:<sección>]`, `exp:<id>[:<sección>]`, `clients` o `members` | confirmed: Marta 2026-12-18
- [x] Quien no puede leer ningún experimento aterriza en `/start` con el modal abierto en su primera organización (o en All members con «New organization» si no tiene ninguna) | confirmed: Marta 2026-12-18
- [x] El botón Settings del sidebar abre los ajustes del experimento actual (o All members si no hay ninguno) | confirmed: Marta 2026-12-18
- [x] Se usa el `Modal` existente con su cabecera «Settings» y su X, en vez de la X dentro del contenido del mock | confirmed: Marta 2026-12-18
- [x] Las entradas del menú y las tarjetas de experimento son enlaces (`router-link replace`), no botones, para cumplir la guardia de `<button>` crudos; solo el disparador del selector es un botón (añadido a la lista de permitidos) | confirmed: Marta 2026-12-18
- [x] El buscador del menú filtra las secciones; sin atajo ⌘K | confirmed: Marta 2026-12-18
- [x] Los nombres `memtrace-demo` y `Acme Labs` del mock no se implementan | confirmed: Marta 2026-12-18
- [x] `useSettingsNav.ts` borrado: quedó sin uso | confirmed: Marta 2026-12-18

## Next step
Marta valida en el navegador (plan de pruebas en el mensaje), `/confirm`, `/accept` y fusión a main. Pendiente fuera de esta tarea: otras páginas de `docs-site/platform/` (data-protection, dashboard, annotations, prompts, roles-and-permissions, getting-started, assistants) aún dicen «Admin →» en vez de «Settings →».

## History
- 2026-12-18: aprobada. Al leer el código: faltaban en `files` los paneles de `components/admin/`, los tests de `dashboard/tests/ui/` y una pantalla de inicio (`StartPage`) para quien no tiene experimento, ya que desaparece `/admin`. Vuelve a definición para ampliar `files` y pedir aprobación otra vez.
- 2026-12-18: definida tras la propuesta 150 del artifact.
- 2026-12-18: construido; typecheck, 1151 tests y build en verde. Sin comprobación visual en navegador.
