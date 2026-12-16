---
id: T-20261216-readme-screenshot
status: done
phase: Adopción (primera impresión del repo)
review: human
files:
  - README.md
  - docs/images/dashboard-overview.png
approved_by: Marta
approved_on: 2026-12-16
fingerprint: b3707939c476
sessions: 019a98bc-3cdb-4d27-905b-c6356aad09b8
accepted_by: Marta
accepted_on: 2026-12-16
---
# Dashboard screenshot in the README

## Request
"3. Hazlo" (from the launch kit: "Un GIF o captura del dashboard en el README: sin imagen, el lanzamiento rinde la mitad.")

## Clarifications
- Q: Which image to use | A: A new screenshot of the dashboard, taken now from the local dashboard with sample data (`make dev-data`); a GIF is left for later | by: Marta
- Q: Where does the Docker Compose demo (Kubernetes friction) fit | A: Separate task, defined later with its own questions; not part of this one | by: Marta

## Target shape
- New file `docs/images/dashboard-overview.png` (screenshot of the dashboard with sample data, no personal data or real keys visible).
- `README.md`: the image right under the tagline, before "Project Pillars":
  `![MemTrace dashboard](docs/images/dashboard-overview.png)`

## Decisions
- Image lives in `docs/images/` (next to the other docs images), not in `docs-site/public`, so it renders on GitHub without the docs site.

## Acceptance criteria
- [x] The screenshot shows the dashboard with sample data and no real emails, keys or names | evidence: provided by Marta; bottom 171 px (user card with name, email and photo) cropped out, checked by viewing the result
- [x] The image renders in the README on the branch on GitHub | evidence: pushed to docs/readme-screenshot; path `docs/images/dashboard-overview.png` exists (Marta to confirm on GitHub)
- [x] `python3 scripts/check-md-links.py` passes | evidence: "OK: 200 Markdown files, no broken relative links"

## Assumptions
- [x] The dashboard is captured in its current UI language and theme, as it is on localhost:8080 | confirmed: Marta 2026-12-16
- [x] The screenshot is the one Marta supplied (taken by her, not by me, because the Chrome extension was not connected) and I cropped the bottom to hide her name, email and photo | confirmed: Marta 2026-12-16

## Next step
Built. Person validates, `/confirm`, `/accept` and merge.

## History
