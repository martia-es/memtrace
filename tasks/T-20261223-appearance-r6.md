---
id: T-20261223-appearance-r6
status: in_progress
phase: R6 (docs/backlog.md)
review: human
files:
  - migrations/postgres/062_appearance.sql
  - deploy/helm/memtrace/migrations/postgres/062_appearance.sql
  - kustomization.yaml
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - docs/backlog.md
  - docs/roadmap.md
  - docs/ui-conventions.md
  - docs-site/
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 0ade0709c48c
sessions: cf2bb625-cc4b-4925-a896-d81b8eae3da5
---
# R6: apariencia (avatar, bienvenida, temas, paleta y vista en la cuenta)

## Request
Marta: «"- R6: apariencia (modo en el perfil, avatar, temas y colores de gráficas)"» y «Quiero hacerlo, pero hazlo en otro artifact no en el que ya tenemos que es muy grande».

Propuesta aprobada: https://claude.ai/artifact/5Dh1TpAYQJSkq68ioFdiDr

## Clarifications
- Q: ¿Hacemos las cuatro cosas (vista en la cuenta, avatar y bienvenida, temas predefinidos, paleta de gráficas)? | A: Las cuatro | by: Marta
- Q: ¿Cómo elige la organización el avatar del asistente? | A: Subir imagen | by: Marta
- Q: Si la organización puede cambiar los colores de las gráficas, ¿cómo? | A: Paletas cerradas | by: Marta
- Q: ¿Te convence el diseño de la propuesta? | A: Sí, adelante | by: Marta

## Target shape
- Settings › Appearance: cuatro temas predefinidos (Mediterráneo, Océano, Bosque, Grafito) que rellenan colores, esquinas y fuente; tres paletas de gráficas (Mediterránea, apta para daltonismo, sobria); avatar (subir/quitar) y mensaje de bienvenida del asistente.
- Chat vacío: avatar y bienvenida de la organización; sin configurar, el texto actual.
- Menú de usuario › Preferencias: cómo abrir el asistente, guardado en la cuenta, con «Usar la de mi organización».

API:
```
PATCH  /api/v1/organizations/{id}/theme            + welcomeMessage, chartPreset
PUT    /api/v1/organizations/{id}/assistant-avatar  (org_admin, imagen en el cuerpo)
DELETE /api/v1/organizations/{id}/assistant-avatar  (org_admin)
GET    /api/v1/organizations/{id}/assistant-avatar  (quien ve la organización)
GET    /api/v1/me                                   + assistantMode
PUT    /api/v1/me/preferences                       { "assistantMode": "dock" | null }
```
Postgres (`062_appearance.sql`): tablas `organization_assistant_avatars` y `user_preferences`.

## Decisions
- Alcance completo y diseño según la propuesta (clarificaciones 1 y 4).
- El avatar reutiliza las reglas de la foto de perfil: JPG, PNG o WebP, 200 KB, recorte cuadrado, tipo detectado por bytes (clarificación 2).
- La paleta es un id de lista cerrada en el tema; afecta a series y colores de marca de las gráficas, nunca a error/ok/aviso ni a tipos de span (clarificación 3).
- Los temas predefinidos solo rellenan el formulario; no se guarda cuál se eligió.
- Campos nuevos del tema opcionales con `null` por defecto: los clientes actuales no se rompen.
- Sin ADR: amplía ADR-063, documentado en `docs/ui-conventions.md`.

## Acceptance criteria
- [ ] Un org_admin elige un tema predefinido, lo guarda y sigue tras recargar
- [ ] La paleta elegida cambia las series de las gráficas en claro y oscuro; error/ok no cambian
- [ ] El avatar y la bienvenida se ven en el chat; quien no es org_admin recibe 403 al cambiarlos
- [ ] La vista elegida en Preferencias se mantiene en otro navegador y respeta las permitidas por la organización
- [ ] Typecheck, tests y build de api y dashboard en verde; migración probada en una base aislada

## Assumptions
- [ ] El selector de vista de la cabecera del chat guarda también en la cuenta
- [ ] La preferencia guardada hoy en `localStorage` no se migra
- [ ] La bienvenida admite hasta 200 caracteres, texto plano y en un solo idioma
- [ ] Textos nuevos en inglés y español

## Next step
Tras `/approve`: registrar la migración, commit, desplegar y probar en el navegador.

## History
- 2026-12-23: la migración también debe registrarse en `kustomization.yaml` y copiarse al chart de Helm (lo exige un test).
- 2026-12-23: las carpetas de tests son `tests/`, no `test/`; se corrige `files` y vuelve a aprobación. Migración, API y dashboard ya escritos.
- 2026-12-23: definida.
