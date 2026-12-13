---
id: T-20261213-profile-photo
status: done
phase: Identity (phase 1.5)
review: human
files:
  - migrations/postgres/056_user_avatars.sql
  - k8s/
  - deploy/helm/
  - api/src/auth.ts
  - api/src/domain/
  - api/src/application/
  - api/src/adapters/
  - api/src/app/api/v1/me/
  - api/src/app/api/v1/users/
  - api/src/dependency-container.ts
  - api/tests/
  - kustomization.yaml
  - dashboard/src/
  - dashboard/tests/
  - docs-site/
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-13
fingerprint: d7b11eeecf6e
sessions: 7f478f88-c2d0-46bb-a9f1-ff12734ab36c
accepted_by: Marta
accepted_on: 2026-12-13
---
# Foto de perfil del usuario

## Request
«1) intentar recoger la foto de perfil del usuario de Google o Microsoft 2) Si no tiene, le pediremos
que suba una foto suya (cada vez que abra la herramienta la debe de salir un recordatorio de que no
tiene foto asignada y es importante para que el resto de la crew le reconozca fácilmente)»

## Clarifications
- Q: ¿Cómo es el recordatorio? | A: Ventana emergente, con «Subir foto» y «Ahora no»; vuelve a salir la próxima vez que abra | by: Marta
- Q: ¿Puede cambiar la foto de Google/Microsoft por una subida a mano? | A: Sí | by: Marta
- Q: ¿Dónde se ve la foto? | A: En toda la app | by: Marta

## Target shape
- Al entrar, la foto de Google/Microsoft se guarda y se refresca en cada login.
- Si no hay foto: ventana «No tienes foto de perfil. Súbela para que el resto de la crew te reconozca» · [Ahora no] [Subir foto].
- Menú de usuario → «Mi foto»: subir, cambiar o quitar (al quitar vuelve la de Google/Microsoft).
- La foto sale en menú de usuario, miembros, accesos, selector de personas y revisores; sin foto, iniciales.

```
Postgres  user_avatars(user_id, provider_image, upload, upload_mime, updated_at)
users.image = URL de la subida si existe; si no, la del proveedor
API       PUT|DELETE /api/v1/me/avatar     GET /api/v1/users/{id}/avatar (requiere sesión)
```

## Decisions
- La foto subida va en Postgres (no hay almacén de ficheros); manda sobre la del proveedor.
- `users.image` sigue siendo lo que leen las pantallas, así no cambian las consultas existentes.
- Sin ADR: tabla nueva en un almacén existente, un solo componente.

## Acceptance criteria
- [x] Login con Google o Microsoft con foto: se ve en el menú de usuario | evidence: Marta lo probó en el cluster local el 2026-12-13: «todo ok»
- [x] Login sin foto: sale la ventana; con «Ahora no» reaparece al volver a abrir la herramienta | evidence: Marta lo probó en el cluster local el 2026-12-13: «todo ok»
- [x] Tras subir foto no sale más la ventana y el resto del equipo la ve | evidence: Marta lo probó en el cluster local el 2026-12-13: «todo ok»
- [x] La foto subida sobrevive a un nuevo login; al quitarla vuelve la del proveedor | evidence: Marta lo probó en el cluster local el 2026-12-13: «todo ok»
- [x] Se rechazan ficheros que no sean imagen o demasiado grandes | evidence: `api/tests/application/avatar-service.test.ts` en verde
- [x] `npm run typecheck` y `npm test` pasan en `api/` y `dashboard/` | evidence: typecheck sin errores; api 1399 passed, dashboard 1062 passed

## Assumptions
- [x] «Cada vez que abra» = cada vez que se carga la herramienta (también al recargar), no en cada cambio de pantalla | confirmed: Marta 2026-12-13
- [x] Se aceptan JPG, PNG o WebP; el navegador la recorta en cuadrado a 256 px antes de subirla (máx. 200 KB en servidor) | confirmed: Marta 2026-12-13
- [x] Google da una imagen con la inicial a quien no tiene foto: cuenta como foto (no se puede distinguir de forma fiable) | confirmed: Marta 2026-12-13
- [x] No se comprueba que la imagen sea de la cara de la persona | confirmed: Marta 2026-12-13
- [x] La foto de Microsoft se pide a 96 px | confirmed: Marta 2026-12-13
- [x] Cualquier persona con sesión puede ver la foto subida de otra si tiene su identificador, aunque sea de otra organización | confirmed: Marta 2026-12-13
- [x] «En toda la app» = menú de usuario, miembros, asistentes y revisores; las listas que solo muestran el email se quedan igual | confirmed: Marta 2026-12-13

## Next step
Fusionada a main con el ok de Marta. Falta `/accept`. `check-helm-parity.py` no se ejecutó en local (no hay `helm`); lo comprueba el CI.

## History
