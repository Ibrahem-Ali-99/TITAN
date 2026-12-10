# Flagship visual acceptance (pass 2)

- **Branch:** `feature/showcase-visual-redesign` (uncommitted changes on HEAD `38445671aff6ddeed4718e37b86a2e25628c6a2b`)
- **Artifact:** `apps/web/.showcase/gh-pages/TITAN` from `npm run build:showcase`

## Viewport captures (1440×900)

- `docs/assets/showcase-flagship/overview-1440x900-viewport.png`
- `docs/assets/showcase-flagship/streaming-1440x900-viewport.png`
- `docs/assets/showcase-flagship/evidence-1440x900-viewport.png`

## Full-page captures (1440×900 width)

- `docs/assets/showcase-flagship/overview-1440x900-full.png`
- `docs/assets/showcase-flagship/streaming-1440x900-full.png`
- `docs/assets/showcase-flagship/evidence-1440x900-full.png`

## Verification

| Check | Result |
|--------|--------|
| `npm run typecheck` | Pass |
| `npm test` | Pass (15 tests) |
| `npm run build:showcase` | Pass |
| `showcase_browser_acceptance.py --serve` | Pass |
| `showcase_visual_gates.py --serve` | Pass |
| `showcase_axe.py --serve --routes / /streaming/ /evidence/` | **Pass** (0 violations) — `axe-flagship.json` |
| `scan_secrets.py` | Pass (exit 0) |