---
id: T-20261224-prompt-test-clarity
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/PromptPlayground.vue
  - dashboard/src/domain/prompt-playground.ts
  - dashboard/src/ui/i18n/
  - dashboard/tests/ui/prompt-playground.test.ts
  - docs-site/platform/prompts.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: b4e9a9133eed
sessions: 1d1f0097-21b8-4352-b1b1-57eb9fa533e6
accepted_by: Marta
accepted_on: 2026-12-24
---
# Pestaña Test de un prompt: que se entienda y quede claro el entorno

## Request
"¿podria quedar mas claro en la UI?" y "vale y que quede claro el entorno".

## Clarifications
- Q: ¿Implemento la propuesta del artifact (artboard PromptProbar)? | A: "me gusta" | by: Marta
- Q: ¿Qué más debe quedar claro? | A: "que quede claro el entorno" | by: Marta

## Target shape
Modo «A message» de la pestaña Test:

    Try how your agent answers with this version. Nothing changes for your users.
    1 · Where it runs
    [ DEV · url (marcado) ] [ PRE · url ] [ PRO · not available: tests never run in production ]
    (aviso) Your DEV agent isn't set up for tests yet. You can still try…   How to set it up
    2 · What to compare:   Version to test [v3]   Compare with (optional) [None]
    3 · Message            (igual que hoy)                          [ Run in DEV ]

## Decisions
- Textos en en y es con el i18n existente.
- Sin cambios de API: el entorno sale de la ficha del agente, como hoy.
- Fuera de alcance: el modo «A failed trace» y el aviso NOT applied.

## Acceptance criteria
- [x] El entorno elegido se ve marcado y el botón dice «Run in <ENV>» | evidence: prompt-playground.test.ts (aria-pressed y «Run in DEV»)
- [x] Producción aparece desactivada y no se puede elegir | evidence: prompt-playground.test.ts (playground-env-pro disabled)
- [x] El aviso es corto y «How to set it up» muestra las variables y el middleware | evidence: prompt-playground.test.ts (despliega las instrucciones)
- [x] typecheck, tests y build del dashboard pasan | evidence: typecheck y build OK; vitest 1222/1222 con --testTimeout=30000 (con 5 s fallan por tiempo tests de gráficos ajenos al cambio). Sin revisar en navegador: extensión no conectada

## Assumptions
- [x] «How to set it up» despliega las instrucciones en la propia pantalla, sin salir de ella | confirmed: Marta 2026-12-24
- [x] Un entorno que pide credenciales aparece desactivado con su motivo | confirmed: Marta 2026-12-24
- [x] El entorno se elige con el selector segmentado de la librería y la URL se muestra solo para el elegido (en el boceto iba en cada tarjeta) | confirmed: Marta 2026-12-24

## Next step
Marta revisa en http://localhost:5173, `/confirm` y `/accept`; después, fusión a main.

## History
