"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import "@/components/pages/evidence/evidence-page.css";

import { PageHeader, StatusPill } from "@/components/ui/ops";

type EvidenceRow = {
  id: string;
  title: string;
  headline: string;
  measured: string;
  workload: string;
  limits: string;
  source: string;
  reproduce?: string;
};

const MONITOR_BEFORE_MS = 119.4;
const MONITOR_AFTER_MS = 13.4;
const MONITOR_RATIO = MONITOR_AFTER_MS / MONITOR_BEFORE_MS;

const EVIDENCE_ROWS: EvidenceRow[] = [
  {
    id: "producer-acks",
    title: "Kafka producer acknowledgements",
    headline: "1,184.964 ack/s · 5,000 records · 4.22 s",
    measured: "Producer callback latency on isolated topic titan.benchmark.acks (ingestion does not consume this topic).",
    workload: "AMD Ryzen 7 9800X3D · 32 GB RAM · local Docker Kafka · seed 71022 · 2026-11-22.",
    limits: "Not end-to-end throughput, warehouse freshness, or HTTP latency.",
    source: "benchmarks/day7-5000.json",
    reproduce: "uv run python scripts/benchmark_ingestion.py with TITAN_BENCH_COUNT=5000",
  },
  {
    id: "metrics-scrape",
    title: "Monitoring /metrics scrape latency",
    headline: "p50 119.4 ms → 13.4 ms after collector offload",
    measured: "GET /metrics wall time while observability collectors run; after moving collection off the request path.",
    workload: "Development API with observability profile · 2026-11-23.",
    limits: "Not user-facing API latency or a capacity SLO.",
    source: "docs/observability.md",
    reproduce: "uv run python scripts/verify_observability.py (read-only development check)",
  },
  {
    id: "sustained-ingest",
    title: "Sustained ingestion persistence",
    headline: "Up to 100/s for 10 s · 1,000 ack + 1,000 persisted · final lag 0",
    measured: "Kafka acknowledgement tracked separately from durable commerce_events reconciliation per phase.",
    workload: "Isolated project titan-clone · seed 20261123 · corrected runner.",
    limits: "10-second phases; not a soak test or production capacity claim.",
    source: "docs/audits/sustained-load.md · benchmarks/sustained-load-summary-2026-11-23.json",
    reproduce: "uv run python scripts/sustained_load.py on isolated clone stack",
  },
  {
    id: "warehouse-publication",
    title: "End-to-end warehouse publication",
    headline: "Silver → ClickHouse + dbt + quality ≈14–16 s (isolated clone sample)",
    measured: "Wall-clock warehouse publish including dbt model builds and quality gate.",
    workload: "titan-clone after deterministic ingest · performance-engineering run.",
    limits: "Dominated by dbt invocation overhead; single-workstation sample.",
    source: "benchmarks/performance-engineering-2026-11-23.json · docs/performance-engineering.md",
    reproduce: "scripts/benchmark_performance.py on isolated clone (.env.clone.example)",
  },
  {
    id: "spark-recovery",
    title: "Spark checkpoint recovery",
    headline: "SIGKILL after Parquet copy · one commit for 9 records · PG/CH agree",
    measured: "Bronze batch commit visibility and serving counts after driver kill.",
    workload: "Isolated spark-crash scenario · documented orders/items/currencies.",
    limits: "Single-batch recovery evidence, not cluster chaos testing.",
    source: "docs/audits/spark-crash-recovery.md",
  },
  {
    id: "idempotent-replay",
    title: "Idempotent replay",
    headline: "Duplicate event_id does not create a second accepted order",
    measured: "PostgreSQL disposition semantics and replay audit rows.",
    workload: "Protected staging acceptance and ingestion hub operations.",
    limits: "Requires admin token / RBAC; not exposed on the static showcase.",
    source: "docs/ingestion-hub.md · docs/releases/v0.2.0-redesign.md",
  },
  {
    id: "quality-gate",
    title: "Quality-gated publication",
    headline: "Failed quality runs do not move wh_active; injected faults remain staged",
    measured: "Blocking quality gate before publication exchange.",
    workload: "Isolated CI and manual fault injection audits.",
    limits: "Single-workstation ClickHouse publication model.",
    source: "docs/quality-ml.md · docs/audits/end-to-end-reliability.md",
  },
  {
    id: "pg-ch-recon",
    title: "PostgreSQL ↔ ClickHouse reconciliation",
    headline: "Serving snapshot currency-separated totals match across stores",
    measured: "Acceptance checks on active warehouse_publication_id.",
    workload: "Release candidate and engineering audits (e.g. 362 orders sample).",
    limits: "Historical staged loads remain in raw tables by design.",
    source: "docs/audits/final-engineering-audit.md · README.md",
  },
  {
    id: "dr-drills",
    title: "Disaster recovery drills",
    headline: "Kafka, Postgres, MinIO, ClickHouse restore evidence committed",
    measured: "Component and coordinated recovery workflows with isolated projects.",
    workload: "GitHub Actions DR workflows and benchmarks/*-dr.json artefacts.",
    limits: "Workstation-scope; not multi-region production DR.",
    source: "benchmarks/coordinated-dr.json · .github/workflows/coordinated-dr.yml",
  },
  {
    id: "ci-verification",
    title: "Automated testing & CI",
    headline: "Ruff, mypy, pytest, web build, Dagster validate, integration pipelines",
    measured: "Hosted CI and documented workstation suites.",
    workload: ".github/workflows/ci.yml plus full-pipeline-ci and spark-image workflows.",
    limits: "Green CI does not certify production deployment.",
    source: ".github/workflows/ci.yml · docs/audits/release-candidate-verification.md",
  },
];

const GROUPS: { id: string; title: string; detail: string; rowIds: string[] }[] = [
  {
    id: "performance",
    title: "Performance",
    detail: "Isolated benchmarks with explicit transport vs persistence scope.",
    rowIds: ["producer-acks", "metrics-scrape", "sustained-ingest", "warehouse-publication"],
  },
  {
    id: "reliability",
    title: "Reliability",
    detail: "Recovery, replay, and restore evidence on isolated stacks.",
    rowIds: ["spark-recovery", "idempotent-replay", "dr-drills"],
  },
  {
    id: "integrity",
    title: "Data integrity",
    detail: "Publication gates and cross-store reconciliation.",
    rowIds: ["quality-gate", "pg-ch-recon"],
  },
  {
    id: "verification",
    title: "Engineering verification",
    detail: "Automated checks that guard regressions in CI.",
    rowIds: ["ci-verification"],
  },
];

const rowsById = Object.fromEntries(EVIDENCE_ROWS.map((row) => [row.id, row]));

const HERO_STATS = [
  {
    label: "Producer acknowledgements",
    value: "1,184.964 ack/s",
    note: "Isolated Kafka topic · 5k records — not pipeline throughput",
  },
  {
    label: "Sustained ingestion",
    value: "100 events/s × 10 s",
    note: "Ack rate measured separately from PostgreSQL persistence",
  },
  {
    label: "Metrics scrape p50",
    value: "119.4 ms → 13.4 ms",
    note: "Collector offload on /metrics only — not user API latency",
  },
] as const;

function MonitoringLatencyCompare() {
  return (
    <section className="evidence-page__latency" aria-labelledby="evidence-latency-title">
      <div className="evidence-page__latency-head">
        <h3 id="evidence-latency-title">Monitoring scrape latency (p50)</h3>
        <p>Horizontal comparison of in-process /metrics wall time before and after collector offload.</p>
      </div>
      <div className="evidence-page__latency-bars">
        <div className="evidence-page__latency-row">
          <span>Before offload</span>
          <div className="evidence-page__latency-track">
            <i style={{ width: "100%" }} />
          </div>
          <strong className="mono">{MONITOR_BEFORE_MS} ms</strong>
        </div>
        <div className="evidence-page__latency-row">
          <span>After offload</span>
          <div className="evidence-page__latency-track">
            <i className="is-after" style={{ width: `${MONITOR_RATIO * 100}%` }} />
          </div>
          <strong className="mono">{MONITOR_AFTER_MS} ms</strong>
        </div>
      </div>
      <p className="evidence-page__latency-note">
        ≈88.8% reduction across 10 in-process calls · scoped to observability collection, not storefront API
        responses.
      </p>
    </section>
  );
}

function EvidenceCard({ row }: { row: EvidenceRow }) {
  return (
    <details className="evidence-page__item">
      <summary>
        <ChevronRight className="evidence-page__chevron" aria-hidden />
        <span className="evidence-page__summary-main">
          <span className="evidence-page__item-title">{row.title}</span>
          <span className="evidence-page__item-headline mono">{row.headline}</span>
        </span>
        <span className="evidence-page__expand">Details</span>
      </summary>
      <div className="evidence-page__item-body">
        <p>{row.measured}</p>
        <p>{row.workload}</p>
        <p className="limit">{row.limits}</p>
        <p>
          Source:{" "}
          <Link href={`https://github.com/Ibrahem-Ali-99/TITAN/blob/master/${row.source}`} target="_blank" rel="noreferrer">
            <span className="mono">{row.source}</span>
          </Link>
        </p>
        {row.reproduce ? (
          <p>
            Reproduce: <code>{row.reproduce}</code>
          </p>
        ) : null}
      </div>
    </details>
  );
}

export function EvidenceDashboard() {
  return (
    <div className="evidence-page">
      <PageHeader
        breadcrumb="Evidence"
        title="Engineering evidence"
        description="Repository-measured outcomes with explicit limits — headlines first, artefacts and reproduction in expandable sections."
        aside={<StatusPill tone="info">Verified artefacts</StatusPill>}
      />

      <section className="evidence-page__hero" aria-labelledby="evidence-hero-title">
        <h2 id="evidence-hero-title">Verified engineering outcomes</h2>
        <p>
          TITAN documents what was executed on a workstation, what passed, and what is explicitly out of scope.
          Producer-ack benchmarks are never presented as pipeline throughput; observability improvements apply to
          metrics collection — not end-user API latency.
        </p>
        <div className="evidence-page__headlines">
          {HERO_STATS.map((item) => (
            <article className="evidence-page__headline" key={item.label}>
              <span>{item.label}</span>
              <b>{item.value}</b>
              <small>{item.note}</small>
            </article>
          ))}
        </div>
      </section>

      <MonitoringLatencyCompare />

      <p className="evidence-page__methodology">
        <strong>Methodology.</strong> Evidence is grouped by concern. Each expandable row links to repository artefacts
        and lists reproduction commands for isolated stacks unless noted otherwise.
      </p>

      {GROUPS.map((group) => (
        <section className="evidence-page__group" key={group.id} aria-labelledby={`evidence-group-${group.id}`}>
          <div className="evidence-page__group-head">
            <h3 id={`evidence-group-${group.id}`}>{group.title}</h3>
            <p>{group.detail}</p>
          </div>
          <div className="evidence-page__group-list">
            {group.rowIds.map((id) => {
              const row = rowsById[id];
              return row ? <EvidenceCard key={row.id} row={row} /> : null;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}