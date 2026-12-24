---
id: T-20261224-dataset-generation
status: done
phase: "Fase 1.75: Evaluación offline"
review: human
files:
  - api/src/
  - api/tests/
  - migrations/postgres/
  - deploy/helm/
  - k8s/
  - dashboard/src/
  - dashboard/tests/
  - docs-site/
  - docs/adrs/
  - docs/roadmap.md
  - docs/backlog.md
  - kustomization.yaml
approved_by: Marta
approved_on: 2026-12-24
fingerprint: c2200a7e7b47
sessions: f27ee6b2-12cc-4727-aa1a-9715e1698cd4
accepted_by: Marta
accepted_on: 2026-12-24
---
# Generar ejemplos de dataset con IA y marcar el origen de cada item

## Request
«Generar dataset a partir de ejemplos de trazas (y con un LLM se generan más ejemplos similares)». «Un botón en la UI y que cada item del dataset tenga un tag de si es real o sintético (y trazabilidad de dónde viene, si creado manual por qué usuario, si traído de trazas, o si generado por IA)».

## Clarifications
- Q: ¿Qué proveedor y clave? | A: Clave por organización (URL, modelo y clave, compatible con OpenAI, cifrada) | by: Marta
- Q: ¿Qué pasa antes de guardar lo generado? | A: Revisar y elegir | by: Marta
- Q: ¿De qué ejemplos parte? | A: Items seleccionados | by: Marta
- Q: ¿Etiqueta de los escritos a mano o importados? | A: Tercera etiqueta «manual» | by: Marta
- Q: Al editar un item sintético o real, ¿qué etiqueta queda? | A: Mantiene su origen | by: Marta
- Q: ¿Quién genera y quién configura la clave? | A: Editores y admin | by: Marta
- Q: ¿Opciones de la ventana? | A: Cantidad + instrucción | by: Marta
- Q: ¿Con qué LLM se valida? | A: Groq | by: Marta

## Target shape
Maqueta: `project/DatasetsGenerar.dc.html` en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD

- Items del dataset: columna **Origen** (Real / Manual / Sintético) con filtro y detalle («Traza 4f9a… · añadida por X», «Creado por X», «IA (modelo) · generado por X», «editado por X»).
- Con filas marcadas: **Generar similares** → cantidad (máx. 50) e instrucción → lista editable → solo lo marcado se guarda como una versión nueva.
- Ajustes de la organización: URL, modelo y clave del LLM (solo admin; la clave no se vuelve a mostrar).

## Decisions
- La clave la configura `org_admin` (`org:manage`); genera quien tiene `dataset:write`.
- La clave se cifra con la caja AES existente (`MEMTRACE_SECRETS_KEY`), como las credenciales de CI.
- El servidor llama al LLM detrás de un puerto; el dashboard solo habla con la API.
- ADR nuevo (frontera de seguridad: clave y datos hacia un tercero).

## Acceptance criteria
- [x] Un admin guarda URL, modelo y clave; la API nunca devuelve la clave y en Postgres está cifrada | evidence: test `dataset-generation-service` (clave sellada, no se devuelve) y Postgres real (`dataset-origin.test.ts`)
- [x] Sin configuración, «Generar similares» explica qué falta | evidence: test de `GenerateItemsModal` y del servicio
- [x] Con Groq, seleccionar items y generar devuelve propuestas sin guardar nada | evidence: Marta lo probó en el clúster local con `openai/gpt-oss-120b` («todo funciona perfecto»)
- [x] Solo las propuestas marcadas se guardan, en una versión nueva, como «Sintético» con modelo y usuario | evidence: tests del servicio y de la ventana
- [x] Items promovidos desde trazas salen como «Real»; el resto como «Manual» | evidence: `originOf`; falta verlo en el navegador
- [x] Editar un item conserva su origen y muestra quién lo editó | evidence: Postgres real: `generatedFrom` se conserva al editar
- [x] Un cliente no puede falsificar el origen por la API | evidence: test `withoutReservedKeys`, aplicado en los esquemas de entrada
- [x] Un usuario sin `dataset:write` no puede generar | evidence: las rutas nuevas pasan por `requireDatasetWrite`; sin test de ruta propio

## Assumptions
- [x] El origen se deriva de `metadata` reservada (`promotedFrom` y una nueva `generatedFrom`, protegidas en servidor); no hay columna nueva en los items | confirmed: Marta 2026-12-24
- [x] Los ejemplos importados de fichero cuentan como «Manual» | confirmed: Marta 2026-12-24
- [x] La URL del LLM pasa la misma protección SSRF que el chat de agentes (un Ollama en local quedaría bloqueado) | confirmed: Marta 2026-12-24
- [x] La ventana avisa de que los items seleccionados se envían al proveedor | confirmed: Marta 2026-12-24
- [x] La etiqueta «Sintético» se mantiene aunque la persona edite la propuesta antes de guardarla | confirmed: Marta 2026-12-24
- [x] Máximo 20 items de partida por generación y límite de peticiones «caras» por usuario | confirmed: Marta 2026-12-24
- [x] Generar y cambiar el modelo quedan en el registro de auditoría | confirmed: Marta 2026-12-24

## Next step
Marta da `/accept`; después, fusión a main.

## History
- 2026-12-24: definición creada.
- 2026-12-24: implementado; añadido `kustomization.yaml` a `files` (registra la migración 066). Se editó antes de estar en la lista.
