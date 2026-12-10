# Showcase visual redesign — audit & rationale

## Method

- Live inspection: https://ibrahem-ali-99.github.io/TITAN/
- Baseline captures: `docs/assets/showcase-redesign/before/` (9 routes × 5 viewports)
- Reference products: Linear, Vercel, Datadog, Dagster (principles only — no branding copy)

## Findings (published build)

| Area | Issue |
| --- | --- |
| Typography | Dense 11–12px body; weak headline hierarchy |
| Color | Purple/cyan “startup dashboard” palette; amber callout disconnected |
| Layout | Flat KPI grid; charts low contrast; excessive border noise |
| Navigation | Narrow rail; generic logo; header cluttered at mobile |
| Streaming | Replay controls utilitarian; no timeline affordance |
| Evidence | Table-only; achievements not scannable for executives |
| Charts | Teal bars on dark mud; legends small |

## Selected direction

**Instrument Slate** (see `docs/design/TITAN-DESIGN-SYSTEM.md`).

## Figma

High-fidelity frames were not exported to Figma MCP in this pass; visual source of truth is implemented CSS + screenshot iterations on branch `feature/showcase-visual-redesign`.

## Non-goals

- Backend, fixtures, recorder, or deployment changes
- New paid fonts or hosted services