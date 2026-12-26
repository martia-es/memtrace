---
id: T-20261226-docs-site-redesign
status: done
phase: docs
review: human
files:
  - docs-site/.vitepress/theme/style.css
  - docs-site/.vitepress/
  - docs-site/index.md
  - docs-site/library/
  - docs-site/platform/
  - docs-site/es/
approved_by: Marta
approved_on: 2026-12-26
fingerprint: 6dd342261de7
sessions: 5991c643-c9bd-48d2-a13e-9a7e747029ca
accepted_by: Marta
accepted_on: 2026-12-26
---
# Docs site: white, minimal redesign

## Request
"Quiero algo mas atractivo, limpio, blanco, minimalista pero siguiendo los colores y lineas actuales"

## Clarifications
- Q: ¿Qué se rediseña en blanco? | A: Toda la web | by: Marta
- Q: ¿Bloques de código claros u oscuros? | A: Claros | by: Marta
- Q: ¿Cómo quieres la portada? | A: Mismo contenido, más aire | by: Marta
- Q: ¿Mantenemos el modo oscuro? | A: Sí, claro por defecto | by: Marta

- Q: (tras ver la propuesta) ¿Cambios? | A: "Algo mas limpio por favor, dale otra vuelta" | by: Marta
- Q: (segunda propuesta) ¿Cambios? | A: "Quiero iconos representativos y en la parte del asistente algo mas representativo" | by: Marta
- Q: (tercera propuesta) ¿Cambios? | A: "me parece demasiado soso todo, quiero algo mas impactante" | by: Marta
- Q: (cuarta propuesta) ¿Cambios? | A: "demasiado feo, grande. Por favor tomatelo en serio" | by: Marta
- Q: (quinta propuesta) ¿Cambios? | A: "no me gusta la captura, quiero un desarrollo propio" | by: Marta

- Q: "Veas todo el proyecto y me des realmente las características; me da la sensación de que no lo estás cubriendo todo en el doc-site" · ¿Actualizo la maqueta con las 7 áreas (con página propia para Mem, Sandboxes e Informes) y la añado a la tarea? | A: Si | by: Marta

## Target shape
Contenido: la portada presenta 7 áreas (Observar, Integrar, Evaluar, Mejorar, Vigilar, Gobernar, Operar) con sus funciones, y
sustituye a las seis tarjetas. El menú y las páginas «Visión general» de Librería y Plataforma siguen esas áreas.
Páginas nuevas en Plataforma, EN y ES: `platform/mem.md`, `platform/sandboxes.md`, `platform/reports.md`
(lo de Sandboxes e Informes sale de `platform/dashboard.md`). La visión general de Librería añade las integraciones que faltan.

La captura se sustituye por una vista de producto propia en HTML (conversaciones, chat, pasos y valoración).
Portada vigente (sustituye a la descripción de portada de abajo): escala contenida, titular y dos botones,
captura real del dashboard, seis tarjetas iguales con icono, sección de inicio con código y pie.

Propuesta en el canvas https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD (portada y página de documentación):
fondo blanco, barra superior blanca con línea de 1px, código sobre turquesa muy pálido, turquesa = acción,
terracota = resaltado, sin degradados ni sombras, portada centrada con una conversación de ejemplo y seis funciones en texto separadas por líneas (sustituye a las tarjetas con maquetas).

## Decisions
- Se conservan tokens de color, tipografías, esquinas 4/6/8 px y líneas de 1px (docs/brand.md).
- Sin degradados (preferencia ya dada).
- El markdown solo cambia en la estructura: portada, visiones generales, menú y las tres páginas nuevas.

## Acceptance criteria
- [x] En modo claro, barra, portada, menú, contenido y código son blancos o casi blancos, en EN y ES | evidence: capturas de `/es/`, `/`, `/es/library/quickstart` y `/es/platform/`; excepción: la portada del artboard 178 (pedida al rechazar) tiene bandas en tinta y turquesa
- [x] El modo oscuro sigue funcionando y el claro es el de por defecto | evidence: captura de `/es/` con apariencia `dark`; `appearance.initialValue: "light"` en config.ts
- [x] La portada muestra las 7 áreas y cada función enlaza a una página que la explica, en EN y ES | evidence: capturas; revisión de todos los enlaces y anclas del HTML generado: 0 rotos
- [x] Mem, Sandboxes e Informes tienen página propia en Plataforma y salen en el menú | evidence: `platform/{mem,sandboxes,reports}.md` y `es/`; captura del menú
- [x] `npm run build` de docs-site termina sin errores | evidence: "build complete"; `python3 scripts/check-md-links.py`: OK
- [x] Sin degradados ni sombras nuevas; se ve bien a 390 px y a 1440 px | evidence: `grep "gradient("` sin resultados (la única sombra es la de los menús flotantes, ya existente); capturas a 390 y 1440 px

## Assumptions
- [x] La portada del artboard 178 tiene bandas en tinta y turquesa (ya no es toda blanca), quita "Empieza en cinco minutos" y la vista de conversación, y lista en cada sección todas sus funciones como enlaces (la maqueta mostraba solo algunas) | confirmed: Marta 2026-12-26
- [x] Portada: "Usuarios y feedback" va en dos enlaces, "A2A" se llama "agentes", "Riesgo y roles" es "Organizaciones y roles", "Despliegues y chat" es "Despliegues" y "Acuerdo entre revisores" es "Acuerdo con personas" | confirmed: Marta 2026-12-26
- [x] La sección "Learning" de `library/mem` pasa a `platform/mem`, e Informes y Harnesses salen de `dashboard` dejando un resumen con enlace | confirmed: Marta 2026-12-26
- [x] Se arregla un enlace roto que ya existía en `library/feedback` (EN y ES) | confirmed: Marta 2026-12-26
- [x] Se oculta la etiqueta repetida de las tarjetas en las visiones generales (ya la dice el título del grupo) | confirmed: Marta 2026-12-26

## Next step
Que Marta lo pruebe (`/confirm`, `/accept`) y, con su OK, fusionar a main.

## History

- 2026-12-26, Marta rejected: portada nueva según el artboard 178
