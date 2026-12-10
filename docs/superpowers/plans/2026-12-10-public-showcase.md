# TITAN Public Engineering Showcase Implementation Plan

> **Branch:** `feature/public-showcase`  
> **Baseline commit:** `a6be78920b9a5c6329ea9b805dd4b8985899d562`  
> **Baseline tests:** `pytest -m "not integration"` → 116 passed, 5 skipped; `apps/web` `npm test` → 12 passed

**Goal:** Ship a GitHub Pages static showcase of the eight-route TITAN console plus `/evidence`, backed by a recorded forecasting-profile snapshot.

**Architecture:** NEXUS-adapted `apps/web/showcase/build.mjs` static export with `NEXT_PUBLIC_SHOWCASE_MODE=replay`, client-side fixture adapter in `lib/api.ts`, fixtures under `apps/web/showcase/fixtures/`. Recording via isolated Compose (`titan-showcase`) and `scripts/record_showcase_snapshot.py`.

**Rollback:** Delete branch; remove `apps/web/showcase/fixtures/snapshot.json` if undesired; no destructive changes to development volumes.

## Acceptance criteria

- [ ] Forecasting profile seed 61226 recorded with manifest + replay bundle
- [ ] `npm run build:showcase` produces static export at `basePath` `/TITAN`
- [ ] Nine routes work offline with honest labels
- [ ] CI: showcase build + secret scan on fixtures
- [ ] Manual `showcase-pages` workflow (no auto deploy)
- [ ] Documentation in `docs/SHOWCASE.md`

## Dependencies

Docker Desktop, Node 26, uv, isolated project `titan-showcase` (clone ports).