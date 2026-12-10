# Portfolio presentation design (TITAN)

## Goal
Make the published showcase client-ready for a Loom demo: professional copy, rich operational history from a real backend re-record, honest single disclosure surface. No redesign, no merge/deploy without approval.

## Copy
- Compact chrome indicator: **Demo workspace**
- Single honesty surface: header info popover (sample/demo data, recorded API responses, no live integrations)
- Remove repeated Synthetic / Static fixtures / no live Kafka / Recorded snapshot badges from page chrome
- Keep Evidence measured claims and limits unchanged
- Action notices on demo-only writes stay brief and accurate

## Data lifecycle (isolated Compose `titan-showcase`)
1. Forecasting history generation + Bronze/Silver + healthy warehouse publish
2. REST + CSV imports (accepted and rejected), quarantine + protected replays (refused, replacement, idempotent)
3. Additional Bronze/Silver for new events
4. Controlled `TITAN_QUALITY_INJECT=revenue_mismatch` warehouse attempt (fails; previous publication retained)
5. Clean warehouse + ML publish (healthy serving state)
6. Record GET fixtures + event replay bundle

## Non-goals
- Inventing benchmarks or Evidence metrics
- Frontend redesign / new dependencies / paid hosting
- Merging or deploying without approval
