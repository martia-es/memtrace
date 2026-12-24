---
id: T-20261224-quickstart-tour
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/components/TourGuide.vue
  - dashboard/src/ui/components/UserMenu.vue
  - dashboard/src/ui/components/OnboardingGuide.vue
  - dashboard/src/ui/layouts/MainLayout.vue
  - dashboard/src/ui/composables/useTour.ts
  - dashboard/src/domain/tour.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs-site/platform/
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 8887262877c1
sessions: 91d00b24-1c8e-43d9-aca8-b3790e1e3fdc
accepted_by: Marta
accepted_on: 2026-12-24
---
# Tour guiado de bienvenida

## Request
«Me gustaria que cuando alguien nuevo entre en la herramienta tenga un tutorial quickstart que le ayude a navegar por la herramienta y entenderla»

## Clarifications
- Q: ¿Qué formato? | A: Tour guiado | by: Marta
- Q: ¿Cuándo debe verlo la persona nueva? | A: Solo la primera vez (Recomendado) | by: Marta
- Q: ¿A quién va dirigido? | A: Según permisos (Recomendado) | by: Marta
- Q: ¿Dónde guardamos que ya lo vio? | A: En el navegador (Recomendado) | by: Marta
- Q: ¿Qué recorre? | A: Menú con navegación (Recomendado) | by: Marta
- Q: ¿Cómo se vuelve a ver? | A: Menú de usuario (Recomendado) | by: Marta
- Q: ¿Qué pasa si no hay trazas? | A: Primera parada: conectar (Recomendado) | by: Marta

## Target shape
Maqueta: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD (lámina «Tour guiado de bienvenida · propuesta»).

    Primer acceso → velo oscuro + entrada del menú resaltada + globo
      «3 de 11 · Conversations · texto de 1-2 frases · Saltar tour / Atrás / Siguiente»
    Siguiente → navega a la pantalla de esa entrada y mueve el globo
    Sin trazas y con permiso técnico → primera parada: guía de conexión del SDK
    Menú de usuario → «Ver tutorial» lo vuelve a lanzar

## Decisions
- Globos sobre el menú, navegando a cada pantalla (clarificaciones 1 y 5).
- Las paradas salen de las entradas del menú que la persona ve, así respetan permisos (clarificación 3).
- El «visto» se guarda en localStorage, sin tocar la API (clarificación 4).
- martia no tiene componente de tour: se crea `TourGuide.vue` en `dashboard/src/ui/components/`.

## Acceptance criteria
- [x] En un navegador sin marca previa, al entrar en un experimento se abre el tour | evidence: `npm test`: 143 ficheros, 1239 tests OK (tour.test.ts, responsive-menu.test.ts)
- [x] Al saltarlo o terminarlo no vuelve a abrirse solo | evidence: `npm test`: 143 ficheros, 1239 tests OK (tour.test.ts, responsive-menu.test.ts)
- [x] «Ver tutorial» en el menú de usuario lo relanza | evidence: typecheck OK; pendiente de ver en navegador (extensión de Chrome no conectada)
- [x] Cada parada navega a su pantalla y solo aparecen las que la persona puede ver | evidence: `npm test`: 143 ficheros, 1239 tests OK (tour.test.ts, responsive-menu.test.ts)
- [x] Sin trazas y con perfil técnico, la primera parada lleva a la guía de conexión | evidence: `npm test`: 143 ficheros, 1239 tests OK (tour.test.ts, responsive-menu.test.ts) (orden de paradas)
- [x] Textos en español e inglés; `npm run typecheck`, `npm test`, `npm run build` pasan | evidence: typecheck sin errores, tests OK, `npm run build` OK

## Assumptions
- [x] Hay una parada por entrada visible del menú (incluidas Sandboxes y Assistants); Model pricing y Settings no tienen parada | confirmed: Marta 2026-12-24
- [x] Quien ya usa la herramienta también lo verá una vez (no hay marca guardada) | confirmed: Marta 2026-12-24
- [x] La marca es por usuario y navegador | confirmed: Marta 2026-12-24
- [x] En pantallas de menos de 900 px el globo va abajo, sin resaltar el menú | confirmed: Marta 2026-12-24
- [x] Quien no tiene `experiment:read` no ve el tour | confirmed: Marta 2026-12-24
- [x] «Sin trazas» es ninguna en los últimos 365 días; la parada de conectar no oscurece la pantalla y la guía la abre la persona | confirmed: Marta 2026-12-24
- [x] Esc cierra el tour y cuenta como visto; si el menú estaba plegado, se despliega | confirmed: Marta 2026-12-24

## Next step
La persona valida en el navegador (http://localhost:5199), `/confirm` y `/accept`; luego merge a main.

## History
- 2026-12-24: definición y maqueta.
- 2026-12-24: construido; sin prueba visual (extensión de Chrome no conectada).
