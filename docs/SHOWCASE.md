# Static console showcase (GitHub Pages)

A free, static copy of the TITAN operations console for public engineering demonstration. It renders the production Next.js dashboards over recorded API fixtures and an event-replay bundle. The hosted site has no live backend.

Status: built from committed fixtures; publishing is manual via the `showcase-pages` workflow after enabling GitHub Pages (Actions source). The compact **Demo workspace** control discloses sample data and recorded responses.

## What it is and is not

| Shown | How |
| --- | --- |
| Nine routes: Overview through Evidence | Production components with `NEXT_PUBLIC_SHOWCASE_MODE=replay` |
| Streaming replay | Client-side playback of `event-replay.jsonl` |
| CSV upload / resume | Preview-only in the demo workspace |
| Engineering evidence | Repository-backed metrics with file links |
| Theme and navigation | Production shell |

| Not shown | Why |
| --- | --- |
| Live Kafka, Spark, ClickHouse, Dagster | Static hosting; disclosed in Demo workspace |
| OIDC / admin tokens | Removed from static export |
| Grafana/Prometheus localhost | Replaced with recorded metrics + evidence links |

## Record a snapshot

Requires Docker Desktop and an isolated project (`titan-showcase`).

```powershell
copy .env.showcase.example .env.showcase
$env:COMPOSE_FILE = "docker-compose.yml;docker-compose.clone.yml;docker-compose.showcase.yml"
$env:COMPOSE_PROJECT_NAME = "titan-showcase"
uv run python scripts/record_showcase_snapshot.py
```

The script:

1. Starts isolated infrastructure.
2. Runs `event_generator --profile forecasting --history-days 42 --seed 61226`.
3. Runs Spark Bronze/Silver and `titan_warehouse` + `titan_ml`.
4. Verifies warehouse readiness and quality gate status.
5. Writes `apps/web/showcase/fixtures/{snapshot,manifest,event-replay}.json(l)`.

Use `--skip-stack` only when the isolated API is already prepared at `API_BASE_URL`.

## Build locally

```powershell
cd apps/web
npm ci
npm run test:showcase
npm run build:showcase
```

Static export: `apps/web/.showcase/out` (upload this tree to GitHub Pages). HTML assets use `/TITAN/...` URLs matching the project site.

Local preview must mirror that URL layout. `build:showcase` also writes `apps/web/.showcase/gh-pages/TITAN/` (a copy of `out` under a repo-named folder):

```powershell
npx serve apps/web/.showcase/gh-pages -l 4173
```

Open `http://127.0.0.1:4173/TITAN/`. Browser acceptance: `uv run python scripts/showcase_browser_acceptance.py --serve`.

## Publish (manual)

1. Enable Pages once: Settings → Pages → **Build and deployment** → Source: **GitHub Actions** (or `gh api repos/OWNER/REPO/pages -X POST -f build_type=workflow`).
2. Run workflow **showcase-pages** from the Actions tab (uploads flat `apps/web/.showcase/out`).

**Live URL:** [https://ibrahem-ali-99.github.io/TITAN/](https://ibrahem-ali-99.github.io/TITAN/)

## Benchmark honesty

Producer acknowledgement samples (`benchmarks/day7-5000.json`) measure **Kafka producer callbacks** on `titan.benchmark.acks`. They are **not** end-to-end pipeline throughput. The Evidence page and README repeat this limitation.