# Portfolio presentation verification

Branch: `fix/portfolio-presentation`  
Artifact: `apps/web/.showcase/gh-pages/TITAN` from `npm run build:showcase`

## Changes
- Compact **Demo workspace** chrome + single honesty popover; removed repeated synthetic/static/no-live Kafka page chorus.
- Re-recorded fixtures through isolated Compose with REST/CSV history, protected replays, controlled `revenue_mismatch` quality failure (prior publication retained), then healthy warehouse + ML.
- Showcase API overlay disables uvicorn `--reload` to avoid OOM during recording.

## Fixture lifecycle (recorded)
- Quality runs: passed → **failed (`revenue_mismatch`)** → passed
- Imports: 2 · Submissions: 5 · Replays: 3 · Warehouse loads: 3 · Monitoring runs: 21
- Serving publication: `27981ec5-81d6-4977-91b1-0f15a0ed5131` (ready)
- Evidence benchmarks unchanged (verified repository artifacts)

## Automated results
- typecheck · lint · unit · showcase contracts · secret scan · browser acceptance: **pass**
- Portfolio Playwright verify: 9 routes × light/dark, dark default, theme persist, 0 axe / console / infra / overflow

## Screenshots
All under `docs/assets/portfolio-presentation/`:
- `overview-dark-1440x900.png`
- `streaming-dark-1440x900.png`
- `data-sources-dark-1440x900.png` (+ `…-390x844.png`)
- `pipelines-dark-1440x900.png`
- `warehouse-dark-1440x900.png`
- `data-quality-dark-1440x900.png`, `data-quality-expanded-dark-1440x900.png`, `data-quality-dark-390x844.png`
- `monitoring-dark-1440x900.png`
- `ml-dark-1440x900.png`
- `evidence-dark-1440x900.png` (+ `…-390x844.png`)

## Recommended Loom sequence (~6–8 min)
1. **Overview** — Demo workspace popover once; KPIs; pipeline flow; recent conflicts/duplicates.
2. **Data Sources** — REST submissions + CSV import history (accepted/rejected).
3. **Streaming** — Play/scrub replay; open inspector; show quarantine.
4. **Pipelines** — DAG + publication history with durations.
5. **Warehouse** — Currency toggles and serving publication.
6. **Data Quality** — Expand evidence; scroll execution history to show failed inject then recovery.
7. **Monitoring** — Health matrix + failed quality/warehouse run in history.
8. **ML** — Serving strategy and evaluation chart.
9. **Evidence** — Measured ack/s vs E2E scopes; open one reliability accordion.

Do not merge or deploy until approved.
