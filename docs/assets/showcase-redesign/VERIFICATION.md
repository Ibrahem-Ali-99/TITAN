# Showcase nine-route verification

**Branch:** `feature/showcase-visual-redesign`  
**Artifact:** `apps/web/.showcase/gh-pages/TITAN` (`npm run build:showcase` from `apps/web`)  
**Recorded:** 2026-12-10 (local session)

## Results

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm test` + `npm run test:showcase` (incl. contract snapshot) | Pass |
| `py -3 scripts/showcase_axe.py --serve` (9 routes × dark + light) | **0 violations** → `axe-report.json` |
| `py -3 scripts/showcase_visual_gates.py --serve` | Pass (no blank charts, overflow, native buttons) |
| `py -3 scripts/showcase_browser_acceptance.py --serve --no-screenshots` | Pass (no console/network errors) |
| `py -3 scripts/scan_secrets.py` | Pass |
| Recharts surfaces (warehouse / monitoring / ml) | Non-zero height + SVG marks after chart-surface fix |

## Screenshots (desktop + mobile)

Primary captures (1440×900 viewport + full-page, 390×844 viewport):

`docs/assets/showcase-redesign/after/{slug}-1440x900-viewport.png`  
`docs/assets/showcase-redesign/after/{slug}-1440x900-full.png`  
`docs/assets/showcase-redesign/after/{slug}-390x844-viewport.png`

Slugs: `overview`, `streaming`, `data-sources`, `pipelines`, `warehouse`, `data-quality`, `ml`, `monitoring`, `evidence`.

Additional viewport archives from earlier passes remain alongside (`1280x800`, `1920x1080`, etc.).

## Notes

- Flagship routes (Overview, Streaming, Evidence) preserved; shared shell/a11y/light-theme tokens only.
- Chart containers use explicit `chart-surface` heights so Recharts renders in static export.
- No push, merge, or deploy performed.