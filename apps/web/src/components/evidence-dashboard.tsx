"use client";

import Link from "next/link";

import { DataTable, PageHeader, Panel, StatusPill, Td, Th } from "@/components/ui/ops";

type EvidenceRow = {
  title: string;
  value: string;
  measured: string;
  workload: string;
  limits: string;
  source: string;
  reproduce?: string;
};

const EVIDENCE: EvidenceRow[] = [
  {
    title: "Kafka producer acknowledgements",
    value: "1,184.964 ack/s · 5,000 records · 4.22 s",
    measured: "Producer callback latency on isolated topic titan.benchmark.acks (ingestion does not consume this topic).",
    workload: "AMD Ryzen 7 9800X3D · 32 GB RAM · local Docker Kafka · seed 71022 · 2026-11-22.",
    limits: "Not end-to-end throughput, warehouse freshness, or HTTP latency.",
    source: "benchmarks/day7-5000.json",
    reproduce: "uv run python scripts/benchmark_ingestion.py with TITAN_BENCH_COUNT=5000",
  },
  {
    title: "Monitoring /metrics scrape latency",
    value: "p50 119.4 ms → 13.4 ms (≈88.8% reduction) · 10 in-process calls",
    measured: "GET /metrics wall time while observability collectors run; after moving collection off the request path.",
    workload: "Development API with observability profile · 2026-11-23.",
    limits: "Not user-facing API latency or a capacity SLO.",
    source: "docs/observability.md",
    reproduce: "uv run python scripts/verify_observability.py (read-only development check)",
  },
  {
    title: "Sustained ingestion persistence",
    value: "Up to 100/s for 10 s · 1,000 ack + 1,000 persisted · final lag 0",
    measured: "Kafka acknowledgement tracked separately; durable commerce_events reconciliation per phase.",
    workload: "Isolated project titan-clone · seed 20261123 · corrected runner.",
    limits: "10-second phases; not a soak test or production capacity claim.",
    source: "docs/audits/sustained-load.md · benchmarks/sustained-load-summary-2026-11-23.json",
    reproduce: "uv run python scripts/sustained_load.py on isolated clone stack",
  },
  {
    title: "End-to-end warehouse publication",
    value: "Silver → ClickHouse + dbt + quality ≈14–16 s (isolated clone sample)",
    measured: "Wall-clock warehouse publish including dbt model builds and quality gate.",
    workload: "titan-clone after deterministic ingest · performance-engineering run.",
    limits: "Dominated by dbt invocation overhead; single-workstation sample.",
    source: "benchmarks/performance-engineering-2026-11-23.json · docs/performance-engineering.md",
    reproduce: "scripts/benchmark_performance.py on isolated clone (.env.clone.example)",
  },
  {
    title: "Spark checkpoint recovery",
    value: "SIGKILL after Parquet copy · one commit for 9 records · PG/CH agree",
    measured: "Bronze batch commit visibility and serving counts after driver kill.",
    workload: "Isolated spark-crash scenario · documented orders/items/currencies.",
    limits: "Single-batch recovery evidence, not cluster chaos testing.",
    source: "docs/audits/spark-crash-recovery.md",
  },
  {
    title: "Idempotent replay",
    value: "Authorized replay persisted; duplicate event_id does not create a second accepted order",
    measured: "PostgreSQL disposition semantics and replay audit rows.",
    workload: "Protected staging acceptance and ingestion hub operations.",
    limits: "Requires admin token / RBAC; not exposed on the static showcase.",
    source: "docs/ingestion-hub.md · docs/releases/v0.2.0-redesign.md",
  },
  {
    title: "Quality-gated publication",
    value: "Failed quality runs do not move wh_active; injected faults remain staged",
    measured: "Blocking quality gate before publication exchange.",
    workload: "Isolated CI and manual fault injection audits.",
    limits: "Single-workstation ClickHouse publication model.",
    source: "docs/quality-ml.md · docs/audits/end-to-end-reliability.md",
  },
  {
    title: "PostgreSQL ↔ ClickHouse reconciliation",
    value: "Serving snapshot currency-separated totals match across stores",
    measured: "Acceptance checks on active warehouse_publication_id.",
    workload: "Release candidate and engineering audits (e.g. 362 orders sample).",
    limits: "Historical staged loads remain in raw tables by design.",
    source: "docs/audits/final-engineering-audit.md · README.md",
  },
  {
    title: "Disaster recovery drills",
    value: "Kafka, Postgres, MinIO, ClickHouse restore evidence committed",
    measured: "Component and coordinated recovery workflows with isolated projects.",
    workload: "GitHub Actions DR workflows and benchmarks/*-dr.json artefacts.",
    limits: "Workstation-scope; not multi-region production DR.",
    source: "benchmarks/coordinated-dr.json · .github/workflows/coordinated-dr.yml",
  },
  {
    title: "Automated testing & CI",
    value: "Ruff, mypy, pytest, web build, Dagster validate, integration pipelines",
    measured: "Hosted CI and documented workstation suites.",
    workload: ".github/workflows/ci.yml plus full-pipeline-ci and spark-image workflows.",
    limits: "Green CI does not certify production deployment.",
    source: ".github/workflows/ci.yml · docs/audits/release-candidate-verification.md",
  },
];

const HERO_STATS = [
  {
    label: "Producer acknowledgements",
    value: "1,184.964 ack/s",
    note: "5,000 records · isolated Kafka topic · not E2E throughput",
  },
  {
    label: "Monitoring scrape latency",
    value: "p50 119.4 → 13.4 ms",
    note: "In-process GET /metrics · not user API SLO",
  },
  {
    label: "Warehouse publication",
    value: "Ready snapshot",
    note: "Quality-gated ClickHouse serving · recorded showcase",
  },
] as const;

export function EvidenceDashboard() {
  return (
    <div>
      <PageHeader
        title="Engineering evidence"
        description="Measured results committed in this repository. Targets and limitations are stated explicitly."
        aside={<StatusPill tone="info">Repository-backed</StatusPill>}
      />
      <div className="evidence-hero" aria-label="Highlighted engineering results">
        {HERO_STATS.map((item) => (
          <article className="evidence-stat" key={item.label}>
            <span>{item.label}</span>
            <b>{item.value}</b>
            <small>{item.note}</small>
          </article>
        ))}
      </div>
      <Panel title="Measured achievements" detail="Each row links to artefacts. Producer ack samples are never labeled as pipeline throughput.">
        <DataTable label="Engineering evidence index">
          <thead>
            <tr>
              <Th>Topic</Th>
              <Th>Value</Th>
              <Th>What was measured</Th>
              <Th>Source</Th>
            </tr>
          </thead>
          <tbody>
            {EVIDENCE.map((row) => (
              <tr key={row.title}>
                <Td>
                  <strong>{row.title}</strong>
                  <div className="text-xs text-zinc-400 mt-1">{row.workload}</div>
                  <div className="text-xs text-amber-200/80 mt-1">{row.limits}</div>
                  {row.reproduce ? <div className="text-xs text-zinc-500 mt-1">Reproduce: {row.reproduce}</div> : null}
                </Td>
                <Td className="font-mono text-xs">{row.value}</Td>
                <Td>{row.measured}</Td>
                <Td>
                  <Link href={`https://github.com/Ibrahem-Ali-99/TITAN/blob/master/${row.source}`} target="_blank" rel="noreferrer">
                    {row.source}
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Panel>
      <p className="text-xs text-zinc-500 mt-4">
        The static showcase renders a recorded snapshot of the operations console. Numbers on this page describe executed repository
        measurements, not live visitor traffic.
      </p>
    </div>
  );
}