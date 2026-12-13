---
id: T-20261213-google-photo
status: done
phase: Identity (phase 1.5)
depends_on: T-20261213-profile-photo
review: human
files:
  - api/src/auth.ts
  - api/src/adapters/outbound/identity-provider/
  - api/tests/
approved_by: Marta
approved_on: 2026-12-13
fingerprint: d690a99e6199
sessions: 7f478f88-c2d0-46bb-a9f1-ff12734ab36c
accepted_by: Marta
accepted_on: 2026-12-13
---
# La foto de Google no se ve

## Request
«no me sale el aviso de que no tengo foto de perfil» (con la foto sin verse en el menú).

## Clarifications
- Q: La foto de Google está guardada como enlace y la CSP del dashboard lo bloquea. ¿Cómo se arregla? | A: Copiar la foto (al iniciar sesión MemTrace la descarga y la guarda, como con Microsoft) | by: Marta

## Target shape
```
login Google → descarga profile.picture (solo https *.googleusercontent.com) → users.image = data:image/…;base64,…
```
La CSP (`img-src 'self' data: blob:`) no cambia. Quien ya tenía el enlace ve su foto tras cerrar sesión y volver a entrar.

## Decisions
- Mismo trato que Microsoft: la web nunca pide imágenes a terceros.

## Acceptance criteria
- [x] Tras cerrar sesión y entrar con Google, la foto se ve en el menú de usuario | evidence: `users.image` pasó a `data:image/jpeg;base64` tras el nuevo login; Marta: «lo veo sii»
- [x] Solo se descargan URLs https de googleusercontent.com, con límite de tamaño y de tiempo | evidence: `api/tests/application/google-photo.test.ts` en verde
- [x] `npm run typecheck` y `npm test` pasan en `api/` | evidence: typecheck sin errores; 1404 passed

## Assumptions
- [x] Si la descarga falla, se conserva lo que hubiera y el login sigue | confirmed: Marta 2026-12-13
- [x] Máximo 200 KB, el mismo límite que las fotos subidas | confirmed: Marta 2026-12-13

## Next step
Fusionada con el ok de Marta. Faltan `/confirm` y `/accept`.

## History
