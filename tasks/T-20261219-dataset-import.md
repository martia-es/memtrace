---
id: T-20261219-dataset-import
status: done
phase: Fase 1 (M3, datasets)
review: human
files:
  - dashboard/package.json
  - dashboard/package-lock.json
  - dashboard/src/ui/dataset-draft.ts
  - dashboard/src/ui/pages/DatasetsPage.vue
  - dashboard/src/ui/pages/DatasetDetailPage.vue
  - dashboard/src/ui/components/ImportItemsModal.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/
  - docs/ui-conventions.md
  - docs/backlog.md
  - docs-site/platform/
approved_by: Marta
approved_on: 2026-12-19
fingerprint: a8ce3316ff0e
sessions: 81e9de8b-3092-4f74-b229-a8b75bfe3548
accepted_by: Marta
accepted_on: 2026-12-19
---
# Datasets: importar JSONL y .xlsx, añadir a un dataset existente y detectar duplicados

## Request
«De los datasets, ¿qué queda?» → M3 del backlog; «hazlo todo». Esta tarea es la mitad de importación; la otra mitad (carpetas, renombrar, duplicar) es `T-20261219-dataset-organize`.

## Clarifications
- Q: ¿Cómo se leen los `.xlsx`? | A: «Librería ligera en el navegador (Recomendada)» | by: Marta
- Q: ¿Cómo se detectan duplicados al importar o añadir items? | A: «Exactos + casi iguales (Recomendada)» | by: Marta
- Q: ¿Se hace antes la propuesta de interfaz en el canvas? | A: «Sí, propuesta primero (Recomendada)»; propuesta 151 publicada y aprobada con «ok» | by: Marta
- Q: Detalles menores (umbral de «casi igual», nombre de la librería, columna de metadata) | A: decididos por Claude por el mandato «sé autónomo»; quedan en Assumptions | by: Marta

## Target shape
Pizarra 151 del canvas (Datasets › Import items). Soltar o elegir un fichero abre `ImportItemsModal`:

```
ImportItemsModal  (.csv · .jsonl · .xlsx)
├─ Destino: ( ) Dataset nuevo   (•) Añadir a uno existente  [weather-questions  v2.0 → v2.1]
├─ Fichero: hoja, columna de input, columna de expected output
├─ Aviso: «5 de 48 filas parecen items que ya tienes» [Omitir las 5]
├─ Tabla de vista previa: # · input · expected · estado (Nuevo / Idéntico / Casi igual)
└─ Importar 43 items   → POST .../changes (una versión nueva)
```

Código (todo en el dashboard, sin API nueva: «añadir» ya existe en `POST .../datasets/{id}/changes`):
- `dataset-draft.ts`: `itemsFromJsonl`, `itemsFromXlsx`, `findDuplicates(newItems, existingItems)` → `exact` | `near` con el item con el que choca.
- Duplicado exacto: mismo `input` tras pasar a minúsculas y colapsar espacios. Casi igual: similitud de texto ≥ 0,9 (sin IA ni embeddings).
- Librería para leer `.xlsx` en el navegador (solo lectura), cargada solo al elegir un `.xlsx`.
- La tarjeta punteada pasa a decir «Drop a .csv, .jsonl or .xlsx»; el dataset abierto gana un botón «Import items».

## Decisions
- Todo en el dashboard: añadir a un dataset existente reutiliza `changes`, y la detección de duplicados compara con los items que la API ya devuelve (clarificaciones 1 y 2).
- Un único modal para los tres formatos y para «nuevo» y «existente», según la pizarra 151 aprobada.
- Textos nuevos en `en.ts` y `es.ts` (convención de i18n) y componentes de `dashboard/src/ui/components/`.

## Acceptance criteria
- [x] Un `.jsonl` y un `.xlsx` crean un dataset con los items esperados, igual que un `.csv` | evidence: pruebas de `itemsFromJsonl`/`itemsFromGrid` y de la página (csv y jsonl crean el dataset); la lectura de un `.xlsx` real de dos hojas devuelve `[{sheet, data}]`, que es lo que consume el modal. El flujo `.xlsx` completo en navegador no se ha probado todavía
- [x] «Añadir a uno existente» publica una versión nueva con solo los items nuevos | evidence: prueba «adds to an existing dataset…»: no crea dataset y el `changes` lleva solo el item que no estaba
- [x] Los duplicados exactos y casi iguales se marcan en la vista previa y se omiten por defecto; el usuario puede conservarlos | evidence: pruebas «reads a .jsonl and warns about rows repeated…» y «keeps the duplicates when asked to»
- [x] `npm run typecheck`, `npm test` y `npm run build` en `dashboard/` pasan, con pruebas de los tres lectores y de `findDuplicates` | evidence: typecheck limpio; «131 passed (131)», «1174 passed (1174)»; build «built in 1.13s»
- [x] `docs/ui-conventions.md`, `docs/backlog.md` (M3) y la guía de datasets de `docs-site/` reflejan lo nuevo; `python3 scripts/check-md-links.py` pasa | evidence: «OK: 282 Markdown files, no broken relative links»

## Assumptions
- [x] Umbral de «casi igual»: similitud ≥ 0,9 sobre el input normalizado (se puede ajustar sin cambiar el contrato) | confirmed: Marta 2026-12-19
- [x] Librería `read-excel-file` (solo lectura, ligera); si pesa demasiado o tiene avisos de seguridad se cambia por otra equivalente y se avisa | confirmed: Marta 2026-12-19
- [x] Tamaño máximo de fichero 5 MB y 5.000 filas por importación, para no bloquear el navegador | confirmed: Marta 2026-12-19
- [x] Una columna llamada `metadata` (JSON) se guarda como metadata del item; el resto de columnas extra se ignoran | confirmed: Marta 2026-12-19

## Next step
Marta aprueba con `/approve T-20261219-dataset-import`.

## History
- 2026-12-19: creada.
