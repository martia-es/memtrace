---
id: T-20261226-login-page
status: done
phase: Phase 1 (Trace)
review: human
files:
  - dashboard/src/ui/pages/LoginPage.vue
  - dashboard/src/ui/i18n/es.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/tests/ui/login-demo.test.ts
approved_by: Marta
approved_on: 2026-12-26
fingerprint: e796cd509574
sessions: fc2553f4-962e-42e6-8cb8-eacca0a71969
accepted_by: Marta
accepted_on: 2026-12-26
---
# More attractive Login page

## Request
"vamos a mejorar la pagina de Login de memtrace, tiene que ser atractiva para animar a alguien a que quiera usarla"

## Clarifications
- Q: Who should the Login page convince? | A: Ambos | by: Marta
- Q: What should be the protagonist? | A: Historia Trace → Mem (Recommended) | by: Marta
- Q: Which visual style? | A: Igual que la app (Recommended) | by: Marta
- Q: What else to add? | A: Enlace a la documentación, Ventajas propias | by: Marta
- Q: Feedback on the second proposal (dark panel)? | A: No me encaja, algo mejor por favor, mas impactante (y diseño mas limpio, blanco) | by: Marta
- Q: Do you like the third proposal (white, giant headline, animated trace)? | A: eso me gusta! | by: Marta
- Q: Where does the docs link point? | A: Fijo a GitHub | by: Marta

## Target shape
As artboard `project/LoginPropuesta.dc.html` in https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD, top to bottom, centered:
- logo (left) and "Cómo conectar tu agente →" (right)
- headline "Tus agentes aprenden de cada fallo." with an animated underline, and one subtitle line
- sign-in buttons: Google, Microsoft, and OIDC / demo when the server offers them
- animated example trace: a step fails, a proposed rule is approved, the trace turns green (9 s loop)

## Decisions
- White, clean design. It replaces the split layout and the advantage chips of the earlier proposals.
- The docs link goes to `https://github.com/martia-es/memtrace/blob/main/docs-site/library/quickstart.md` (public repository).
- CSS animation only, no new dependencies. `docs-site/` needs no change.

## Acceptance criteria
- [x] Login matches the accepted proposal in the running dashboard | evidence: headless Chrome screenshots of `/login` on the vite dev server, 1440x900 (not deployed to the cluster)
- [x] Readable in dark mode and below 900px | evidence: screenshots with `body--dark` at 1440px and light at 390px
- [x] Animation is off with prefers-reduced-motion, showing the final state | evidence: screenshot with `--force-prefers-reduced-motion`
- [x] Google, Microsoft, OIDC, demo and the sign-in error messages still work | evidence: sign-in script unchanged, demo tests pass, `?error=AccessDenied` shown in screenshot; real OAuth sign-in not tried
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/` | evidence: all pass, 1265 tests

## Assumptions
- [x] The example trace is labelled "ejemplo" (invented data) | confirmed: Marta 2026-12-26
- [x] Dark mode uses the app tokens (dark background), although the proposal only shows light | confirmed: Marta 2026-12-26
- [x] The two soft shadows of the proposal are kept (no gradients) | confirmed: Marta 2026-12-26
- [x] The app font is used; texts are also translated to English | confirmed: Marta 2026-12-26
- [x] Below 900px the buttons stack, the trace shrinks and its error text is hidden (the header still says "1 error") | confirmed: Marta 2026-12-26

## Next step
Marta validates; then `/confirm`, `/accept` and merge into main.

## History
