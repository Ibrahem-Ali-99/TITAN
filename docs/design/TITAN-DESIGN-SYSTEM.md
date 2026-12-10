# TITAN design system — Instrument Slate (showcase v3)

## Visual direction

**Selected: Instrument Slate** — dark, high-contrast operations UI inspired by Linear and Vercel, with a single electric-blue accent and mint status semantics. Optimized for technical credibility and reading comfort at 15px body scale.

**Explored alternative: Warm Signal** — amber-forward observability palette (Grafana-adjacent). Rejected to avoid generic “monitoring template” aesthetics and excessive warm accents.

## Tokens

| Token | Dark | Role |
| --- | --- | --- |
| `--bg` | `#050506` | Application canvas |
| `--sidebar` | `#08080a` | Navigation rail |
| `--card` | `#0c0c0f` | Panels and KPI surfaces |
| `--raised` | `#121218` | Nested surfaces |
| `--border` | `rgba(255,255,255,0.07)` | Structure |
| `--accent` | `#3b82f6` | Primary actions, active nav |
| `--success` | `#34d399` | Healthy / accepted |
| `--warning` | `#fbbf24` | Pending / attention |
| `--critical` | `#f87171` | Failed / blocked |

Typography: **Plus Jakarta Sans** (UI), **JetBrains Mono** (metrics, IDs, timestamps).

Spacing: 4px grid (`--space-1` … `--space-5` in `globals.css`), panel padding 20–22px, content max-width **1480px**.

Radii: **6px** controls, **10px** cards, **14px** hero blocks.

## Components

- **Shell** — 252px sidebar, gradient wordmark mark, grouped navigation.
- **titan-hero** — Overview introduction and exploration links.
- **stream-deck** — Streaming replay transport, timeline, and controls.
- **evidence-hero** — Top-of-page benchmark highlights with scoped disclaimers.
- **Panel / KPI / metric-strip** — Shared ops primitives (`components/ui/ops.tsx`).

## Charts

Recharts theme uses CSS variables `--chart-grid` and `--chart-axis`. Currency lines: blue / green / amber. Activity bars: accent blue.

## Showcase honesty

- Banner and hero meta disclose recorded snapshot, seed, and simulated writes.
- Evidence hero repeats producer-ack vs E2E and monitoring scope limitations.

Implementation: `apps/web/src/app/titan-premium.css` (imported from `layout.tsx`).