# Showcase final polish verification

Generated from static showcase export on branch `fix/showcase-final-polish`.

## Changes
- Data Quality: expanded evidence renders as a full-width table row (`colSpan` across all columns) beneath the selected check; technical IDs and evidence text wrap on desktop and mobile. Table heading is **Validation checks**.
- Mobile KPIs (Data Quality + Evidence): denser padding and responsive two-column layouts where values fit without clipping; desktop layouts preserved.
- Evidence benchmarks: numeric value and unit typography kept consistent; benchmark scope shown directly under headline metrics (isolated Kafka acknowledgement throughput vs end-to-end pipeline performance). Exact measured values and limitations preserved.
- Prior polish retained: semantic DQ badges, dark default + persisted preference, shadcn shell.

## Results
- First-visit dark: **true**
- Theme persistence (light across nav + refresh): **pass**
- Routes × themes axe unresolved: **0**
- Mobile overflow (DQ + Evidence): **0**
- Console errors / live infra requests: **0**
- typecheck · lint · unit · showcase contracts · secret scan · browser acceptance: **pass**

## Screenshots inspected
- `data-quality-evidence-expanded-dark-1440x900.png` / `…-light-…`: full-width expanded evidence under the check; no last-cell clipping.
- `data-quality-dark-390x844.png` / `evidence-dark-390x844.png`: two-column KPI density without clipping.
- `evidence-dark-1440x900.png`: value/unit consistency and scope lines under headline metrics.
