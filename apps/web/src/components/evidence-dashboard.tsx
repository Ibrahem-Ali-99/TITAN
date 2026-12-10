"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { PageFrame, PageSection } from "@/components/page-frame";
import { StatusBadge } from "@/components/status-badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type EvidenceRow = {
  id: string;
  title: string;
  headline: string;
  measured: string;
  workload: string;
  limits: string;
  source: string;
  reproduce?: string;
  /** Dominant display value for featured cards (exact measured scope). */
  primary: string;
  secondary?: string;
};

const MONITOR_BEFORE_MS = 119.4;
const MONITOR_AFTER_MS = 13.4;
const MONITOR_RATIO = MONITOR_AFTER_MS / MONITOR_BEFORE_MS;

const EVIDENCE_ROWS: EvidenceRow[] = [
  {
    id: "producer-acks",
    title: "Kafka producer acknowledgements",
    headline: "1,184.964 ack/s · 5,000 records · 4.22 s",
    primary: "1,184.964 ack/s",
    secondary: "5,000 records · 4.22 s",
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
    primary: "119.4 → 13.4 ms",
    secondary: "p50 after collector offload",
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
    primary: "100/s · lag 0",
    secondary: "1,000 ack + 1,000 persisted · 10 s",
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
    primary: "≈14–16 s",
    secondary: "Silver → ClickHouse + dbt + quality",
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
    primary: "1 commit · 9 records",
    secondary: "SIGKILL recovery · PG/CH agree",
    measured: "Bronze batch commit visibility and serving counts after driver kill.",
    workload: "Isolated spark-crash scenario · documented orders/items/currencies.",
    limits: "Single-batch recovery evidence, not cluster chaos testing.",
    source: "docs/audits/spark-crash-recovery.md",
  },
  {
    id: "idempotent-replay",
    title: "Idempotent replay",
    headline: "Duplicate event_id does not create a second accepted order",
    primary: "No duplicate order",
    secondary: "Duplicate event_id rejected",
    measured: "PostgreSQL disposition semantics and replay audit rows.",
    workload: "Protected staging acceptance and ingestion hub operations.",
    limits: "Requires admin token / RBAC; not exposed on the static showcase.",
    source: "docs/ingestion-hub.md · docs/releases/v0.2.0-redesign.md",
  },
  {
    id: "quality-gate",
    title: "Quality-gated publication",
    headline: "Failed quality runs do not move wh_active; injected faults remain staged",
    primary: "wh_active blocked",
    secondary: "Failed gates stay staged",
    measured: "Blocking quality gate before publication exchange.",
    workload: "Isolated CI and manual fault injection audits.",
    limits: "Single-workstation ClickHouse publication model.",
    source: "docs/quality-ml.md · docs/audits/end-to-end-reliability.md",
  },
  {
    id: "pg-ch-recon",
    title: "PostgreSQL ↔ ClickHouse reconciliation",
    headline: "Serving snapshot currency-separated totals match across stores",
    primary: "Totals match",
    secondary: "Currency-separated serving snapshot",
    measured: "Acceptance checks on active warehouse_publication_id.",
    workload: "Release candidate and engineering audits (e.g. 362 orders sample).",
    limits: "Historical staged loads remain in raw tables by design.",
    source: "docs/audits/final-engineering-audit.md · README.md",
  },
  {
    id: "dr-drills",
    title: "Disaster recovery drills",
    headline: "Kafka, Postgres, MinIO, ClickHouse restore evidence committed",
    primary: "4-store restore",
    secondary: "Kafka · Postgres · MinIO · ClickHouse",
    measured: "Component and coordinated recovery workflows with isolated projects.",
    workload: "GitHub Actions DR workflows and benchmarks/*-dr.json artefacts.",
    limits: "Workstation-scope; not multi-region production DR.",
    source: "benchmarks/coordinated-dr.json · .github/workflows/coordinated-dr.yml",
  },
  {
    id: "ci-verification",
    title: "Automated testing & CI",
    headline: "Ruff, mypy, pytest, web build, Dagster validate, integration pipelines",
    primary: "Full CI suite",
    secondary: "Ruff · mypy · pytest · web · Dagster",
    measured: "Hosted CI and documented workstation suites.",
    workload: ".github/workflows/ci.yml plus full-pipeline-ci and spark-image workflows.",
    limits: "Green CI does not certify production deployment.",
    source: ".github/workflows/ci.yml · docs/audits/release-candidate-verification.md",
  },
];

const ARCHITECTURE_RELIABILITY_IDS = [
  "spark-recovery",
  "idempotent-replay",
  "quality-gate",
  "pg-ch-recon",
  "dr-drills",
  "warehouse-publication",
  "sustained-ingest",
  "producer-acks",
] as const;

const REPRODUCIBILITY_IDS = [
  "ci-verification",
  "metrics-scrape",
  "producer-acks",
  "sustained-ingest",
  "warehouse-publication",
  "dr-drills",
] as const;

const rowsById = Object.fromEntries(EVIDENCE_ROWS.map((row) => [row.id, row])) as Record<string, EvidenceRow>;

const FEATURED_IDS = ["producer-acks", "metrics-scrape", "sustained-ingest", "warehouse-publication"] as const;

function githubSourceUrl(source: string) {
  const primary = source.split("·")[0].trim();
  return `https://github.com/Ibrahem-Ali-99/TITAN/blob/master/${primary}`;
}

function MonitoringLatencyCompare() {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Monitoring scrape latency (p50)</CardTitle>
        <CardDescription>In-process /metrics wall time before and after collector offload</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="w-28 shrink-0 text-sm">Before</span>
            <div className="bg-muted h-3 min-w-0 flex-1 overflow-hidden rounded-full">
              <div className="bg-amber-500/80 h-full w-full rounded-full" />
            </div>
            <strong className="font-mono text-sm tabular-nums">{MONITOR_BEFORE_MS} ms</strong>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="w-28 shrink-0 text-sm">After</span>
            <div className="bg-muted h-3 min-w-0 flex-1 overflow-hidden rounded-full">
              <div
                className="bg-emerald-500/80 h-full rounded-full"
                style={{ width: `${MONITOR_RATIO * 100}%` }}
              />
            </div>
            <strong className="font-mono text-sm tabular-nums">{MONITOR_AFTER_MS} ms</strong>
          </div>
        </div>
        <p className="text-muted-foreground text-xs">≈88.8% reduction · observability collection only</p>
      </CardContent>
    </Card>
  );
}

function AchievementCard({ row }: { row: EvidenceRow }) {
  return (
    <Card className="h-full gap-3 py-4">
      <CardHeader className="gap-1.5 px-4">
        <CardDescription>{row.title}</CardDescription>
        <CardTitle className="font-mono text-xl leading-tight font-semibold tracking-tight sm:text-2xl">
          {row.primary}
        </CardTitle>
        {row.secondary ? <p className="text-muted-foreground text-xs">{row.secondary}</p> : null}
      </CardHeader>
    </Card>
  );
}

function EvidenceDetailAccordion({ row }: { row: EvidenceRow }) {
  return (
    <AccordionItem value={row.id}>
      <AccordionTrigger className="text-left text-sm">
        <span className="flex flex-col gap-0.5 pr-2 text-left">
          <span>{row.title}</span>
          <span className="text-muted-foreground font-mono text-xs font-normal">{row.headline}</span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="flex flex-col gap-2 text-sm">
        <p>{row.measured}</p>
        <p className="text-muted-foreground">{row.workload}</p>
        <p className="text-muted-foreground italic">Limits: {row.limits}</p>
        <p>
          Source:{" "}
          <Link
            className="text-primary inline-flex items-center gap-1 underline-offset-4 hover:underline"
            href={githubSourceUrl(row.source)}
            target="_blank"
            rel="noreferrer"
          >
            <span className="font-mono text-xs">{row.source}</span>
            <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        </p>
        {row.reproduce ? (
          <p>
            Reproduce: <code className="bg-muted rounded px-1.5 py-0.5 text-xs">{row.reproduce}</code>
          </p>
        ) : null}
      </AccordionContent>
    </AccordionItem>
  );
}

export function EvidenceDashboard() {
  const featured = FEATURED_IDS.map((id) => rowsById[id]).filter(Boolean);
  const architectureRows = ARCHITECTURE_RELIABILITY_IDS.map((id) => rowsById[id]).filter(Boolean);
  const reproducibilityRows = REPRODUCIBILITY_IDS.map((id) => rowsById[id]).filter(Boolean);

  return (
    <PageFrame
      title="Engineering evidence"
      description="Repository-measured outcomes with explicit limits — achievements first, methodology in expandable details."
      aside={<StatusBadge tone="info">Verified artefacts</StatusBadge>}
    >
      <PageSection className="flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {featured.map((row) => (
            <AchievementCard key={row.id} row={row} />
          ))}
        </div>

        <MonitoringLatencyCompare />

        <section aria-labelledby="evidence-architecture-title" className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight" id="evidence-architecture-title">
              Architecture &amp; reliability
            </h2>
            <p className="text-muted-foreground text-sm">
              Methodology, limits, and sources for recovery, gates, and reconciliation evidence.
            </p>
          </div>
          <Accordion type="multiple" className="rounded-lg border px-4" defaultValue={["spark-recovery"]}>
            {architectureRows.map((row) => (
              <EvidenceDetailAccordion key={row.id} row={row} />
            ))}
          </Accordion>
        </section>

        <section aria-labelledby="evidence-repro-title" className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight" id="evidence-repro-title">
              Reproducibility
            </h2>
            <p className="text-muted-foreground text-sm">
              Commands and CI workflows for isolated stacks. Green CI does not certify production deployment.
            </p>
          </div>
          <Accordion type="multiple" className="rounded-lg border px-4">
            {reproducibilityRows.map((row) => (
              <EvidenceDetailAccordion key={row.id} row={row} />
            ))}
          </Accordion>
        </section>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Full evidence catalogue</CardTitle>
            <CardDescription>All recorded outcomes — exact headlines preserved</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {EVIDENCE_ROWS.map((row) => (
              <div className="border-border flex flex-col gap-1 rounded-lg border p-3" key={row.id}>
                <p className="text-sm font-medium">{row.title}</p>
                <p className="font-mono text-sm font-semibold">{row.primary}</p>
                <p className="text-muted-foreground font-mono text-[11px]">{row.headline}</p>
                <Link
                  className="text-primary mt-1 inline-flex items-center gap-1 text-xs underline-offset-4 hover:underline"
                  href={githubSourceUrl(row.source)}
                  target="_blank"
                  rel="noreferrer"
                >
                  View source
                  <ExternalLink className="size-3" aria-hidden />
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      </PageSection>
    </PageFrame>
  );
}
