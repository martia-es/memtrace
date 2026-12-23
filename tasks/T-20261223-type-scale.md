---
id: T-20261223-type-scale
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/
  - dashboard/tests/
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 33fac5db94f7
sessions: 0d74fa06-d83c-4daa-8e3c-ebd4a5a5a355
accepted_by: Marta
accepted_on: 2026-12-23
---
# Escala tipográfica unificada en el dashboard

## Request
"no todas las pantallas tienen el mismo tamaño de letra, revisa todo el frontal para que este unificado"

## Clarifications
- Q: ¿Qué escala quieres? (hoy hay 28 tamaños, de 8,5 a 36 px) | A: Cómoda: etiquetas 12, texto 14, lectura 15, subtítulos 16, títulos 20, cifras 28 | by: Marta
- Q: ¿Ajustamos también los tamaños de la librería martia? | A: Sí, todo | by: Marta

## Target shape
`styles/app.css` define las variables y todo el frontal las usa (propuesta visual en el canvas, lámina "Escala tipográfica unificada"):

```css
--mt-fs-sm: 12px;   /* chips, cabeceras de tabla, fechas, ejes */
--mt-fs-md: 14px;   /* texto normal, menús, botones, formularios */
--mt-fs-read: 15px; /* chat, prompts, respuestas */
--mt-fs-lg: 16px;   /* títulos de tarjeta, panel, modal */
--mt-fs-xl: 20px;   /* título de página */
--mt-fs-kpi: 28px;  /* cifras */

/* antes */ font-size: 12.5px;
/* después */ font-size: var(--mt-fs-md);
```

## Decisions
- Seis pasos como variables CSS; no quedan `font-size` en px sueltos (Clarification 1).
- martia se sobrescribe en `styles/martia-bridge.css` (Clarification 2).
- Los gráficos ECharts usan las mismas cifras desde una constante en TS (no leen variables CSS).
- La escala se documenta en `docs/ui-conventions.md` y un test impide volver a escribir px sueltos.

## Acceptance criteria
- [x] Ningún `font-size` en px fuera de la definición de la escala (test) | evidence: tests/type-scale.test.ts en verde
- [x] Botones, inputs y tablas de martia se ven con la escala | evidence: styles/martia-type.css cubre todas las reglas con tamaño de la librería (test)
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: typecheck sin errores, 1217 tests y build correctos (antes de añadir el test nuevo)
- [ ] Revisión en navegador de las pantallas principales sin textos cortados ni desbordes

## Assumptions
- [x] La portada de login conserva su título fluido (`clamp`) | confirmed: Marta 2026-12-23
- [x] Los iconos dimensionados con `font-size` conservan su tamaño | confirmed: Marta 2026-12-23
- [x] `docs-site/` no cambia: no afecta al uso de la librería | confirmed: Marta 2026-12-23
- [x] Redondeo: 10-12 px → 12; 12,5-14 → 14; 16-18 → 16; cifras de 22-36 px → 28; número central del donut 24 → 20 | confirmed: Marta 2026-12-23

## Next step
Marta revisa en el navegador (la extensión de Chrome no estaba conectada), `/confirm` y `/accept`; después, fusión a main.

## History
