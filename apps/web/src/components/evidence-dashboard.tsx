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
  /** Numeric/headline portion rendered in mono; unit rendered beside it. */
  primaryValue: string;
  primaryUnit?: string;
  secondary?: string;
  /** Benchmark scope shown under the headline metric. */
  scope?: string;
};

const MONITOR_BEFORE_MS = 119.4;
const MONITOR_AFTER_MS = 13.4;
const MONITOR_RATIO = MONITOR_AFTER_MS / MONITOR_BEFORE_MS;
const MONITOR_REDUCTION_PCT = (((MONITOR_BEFORE_MS - MONITOR_AFTER_MS) / MONITOR_BEFORE_MS) * 100).toFixed(1);

const EVIDENCE_ROWS: EvidenceRow[] = [
  {
    id: "producer-acks",
    title: "Kafka producer acknowledgements",
    headline: "1,184.964 ack/s · 5,000 records · 4.22 s",
    primary: "1,184.964 ack/s",
    primaryValue: "1,184.964",
    primaryUnit: "ack/s",
    secondary: "5,000 records · 4.22 s",
    scope: "Isolated Kafka acknowledgement throughput",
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
    primaryValue: "119.4 → 13.4",
    primaryUnit: "ms",
    secondary: "p50 after collector offload",
    scope: "Observability scrape path only",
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
    primaryValue: "100/s · lag 0",
    secondary: "1,000 ack + 1,000 persisted · 10 s",
    scope: "Ack + durable persistence reconciliation",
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
    primaryValue: "≈14–16",
    primaryUnit: "s",
    secondary: "Silver → ClickHouse + dbt + quality",
    scope: "End-to-end pipeline performance",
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
    primaryValue: "1 commit · 9 records",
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
    primaryValue: "No duplicate order",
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
    primaryValue: "wh_active blocked",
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
    primaryValue: "Totals match",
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
    primaryValue: "4-store restore",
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
    primaryValue: "Full CI suite",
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
] as const;

const REPRODUCIBILITY_IDS = [
  "ci-verification",
  "metrics-scrape",
  "producer-acks",
  "sustained-ingest",
  "warehouse-publication",
  "dr-drills",
] as const;

const rowsById = Object.fromEntries(EVIDENCE_ROWS.map((row) => [row.id, row])) as Record<
  string,
  EvidenceRow
>;

const FEATURED_IDS = [
  "producer-acks",
  "metrics-scrape",
  "sustained-ingest",
  "warehouse-publication",
] as const;

function githubSourceUrl(source: string) {
  const primary = source.split("·")[0].trim();
  return `https://github.com/Ibrahem-Ali-99/TITAN/blob/master/${primary}`;
}

function MonitoringLatencyCompare() {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="gap-1 px-5 pt-5 pb-3">
        <CardTitle className="text-base">Monitoring scrape latency (p50)</CardTitle>
        <CardDescription>
          In-process /metrics wall time before and after collector offload
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-5 pb-5">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_5.5rem] items-center gap-3">
            <span className="text-muted-foreground text-sm">Before</span>
            <div className="bg-muted h-3.5 min-w-0 overflow-hidden rounded-full">
              <div className="bg-amber-500/85 h-full w-full rounded-full" />
            </div>
            <strong className="font-mono text-right text-sm tabular-nums">
              {MONITOR_BEFORE_MS} ms
            </strong>
          </div>
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_5.5rem] items-center gap-3">
            <span className="text-muted-foreground text-sm">After</span>
            <div className="bg-muted h-3.5 min-w-0 overflow-hidden rounded-full">
              <div
                className="bg-emerald-500/85 h-full rounded-full"
                style={{ width: `${MONITOR_RATIO * 100}%` }}
              />
            </div>
            <strong className="font-mono text-right text-sm tabular-nums">
              {MONITOR_AFTER_MS} ms
            </strong>
          </div>
        </div>
        <p className="text-muted-foreground text-xs">
          ≈{MONITOR_REDUCTION_PCT}% reduction · observability collection only — not user-facing API
          latency
        </p>
      </CardContent>
    </Card>
  );
}

function AchievementCard({ row }: { row: EvidenceRow }) {
  return (
    <Card className="h-full min-h-0 gap-0 py-0 md:min-h-[9.25rem]">
      <CardHeader className="flex h-full flex-col gap-2 px-3 py-3 md:gap-3 md:px-5 md:py-5">
        <CardDescription className="text-[10px] leading-snug font-medium tracking-wide uppercase md:text-xs">
          {row.title}
        </CardDescription>
        <CardTitle className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-none font-semibold tracking-tight">
          <span className="font-mono text-xl tabular-nums md:text-[1.65rem]">{row.primaryValue}</span>
          {row.primaryUnit ? (
            <span className="text-muted-foreground font-mono text-sm font-medium tabular-nums md:text-base">
              {row.primaryUnit}
            </span>
          ) : null}
        </CardTitle>
        {row.scope ? (
          <p className="text-foreground/80 text-[11px] leading-snug font-medium md:text-xs">{row.scope}</p>
        ) : null}
        {row.secondary ? (
          <p className="text-muted-foreground mt-auto text-[11px] leading-snug md:text-xs">{row.secondary}</p>
        ) : null}
      </CardHeader>
    </Card>
  );
}

function EvidenceDetailAccordion({ row }: { row: EvidenceRow }) {
  return (
    <AccordionItem value={row.id}>
      <AccordionTrigger className="py-3.5 text-left text-sm hover:no-underline">
        <span className="flex min-w-0 flex-col gap-1 pr-3 text-left">
          <span className="font-medium">{row.title}</span>
          <span className="text-muted-foreground font-mono text-xs font-normal tabular-nums">
            {row.headline}
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="flex flex-col gap-2.5 pb-4 text-sm">
        <p>{row.measured}</p>
        <p className="text-muted-foreground text-xs">{row.workload}</p>
        <p className="text-muted-foreground text-xs italic">Limits: {row.limits}</p>
        <p className="text-xs">
          Source:{" "}
          <Link
            className="text-primary inline-flex items-center gap-1 underline-offset-4 hover:underline"
            href={githubSourceUrl(row.source)}
            target="_blank"
            rel="noreferrer"
          >
            <span className="font-mono">{row.source}</span>
            <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        </p>
        {row.reproduce ? (
          <p className="text-xs">
            Reproduce:{" "}
            <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-[11px]">
              {row.reproduce}
            </code>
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
      description="Measured repository outcomes first. Methodology, limits, and reproduction stay in expandable details."
      aside={<StatusBadge tone="info">Verified artefacts</StatusBadge>}
    >
      <PageSection className="flex flex-col gap-4 md:gap-6">
        <div className="grid grid-cols-2 gap-2 md:gap-3 xl:grid-cols-4">
          {featured.map((row) => (
            <AchievementCard key={row.id} row={row} />
          ))}
        </div>

        <MonitoringLatencyCompare />

        <section aria-labelledby="evidence-architecture-title" className="flex flex-col gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight" id="evidence-architecture-title">
              Architecture &amp; reliability
            </h2>
            <p className="text-muted-foreground text-sm">
              Recovery, gates, and reconciliation — expand a row for limits and sources.
            </p>
          </div>
          <Accordion
            type="multiple"
            className="border-border rounded-xl border px-4"
            defaultValue={["spark-recovery"]}
          >
            {architectureRows.map((row) => (
              <EvidenceDetailAccordion key={row.id} row={row} />
            ))}
          </Accordion>
        </section>

        <section aria-labelledby="evidence-repro-title" className="flex flex-col gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight" id="evidence-repro-title">
              Reproducibility
            </h2>
            <p className="text-muted-foreground text-sm">
              Commands and CI workflows for isolated stacks. Green CI does not certify production
              deployment.
            </p>
          </div>
          <Accordion type="multiple" className="border-border rounded-xl border px-4">
            {reproducibilityRows.map((row) => (
              <EvidenceDetailAccordion key={row.id} row={row} />
            ))}
          </Accordion>
        </section>

        <section aria-labelledby="evidence-catalogue-title" className="flex flex-col gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight" id="evidence-catalogue-title">
              Full evidence catalogue
            </h2>
            <p className="text-muted-foreground text-sm">
              Exact headlines preserved for every recorded outcome.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {EVIDENCE_ROWS.map((row) => (
              <div
                className="border-border bg-card flex min-h-[7.5rem] flex-col gap-2 rounded-xl border p-4"
                key={row.id}
              >
                <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  {row.title}
                </p>
                <p className="font-mono text-lg leading-tight font-semibold tabular-nums">
                  {row.primary}
                </p>
                <p className="text-muted-foreground font-mono text-[11px] leading-snug">
                  {row.headline}
                </p>
                <Link
                  className="text-primary mt-auto inline-flex items-center gap-1 pt-1 text-xs underline-offset-4 hover:underline"
                  href={githubSourceUrl(row.source)}
                  target="_blank"
                  rel="noreferrer"
                >
                  View source
                  <ExternalLink className="size-3" aria-hidden />
                </Link>
              </div>
            ))}
          </div>
        </section>
      </PageSection>
    </PageFrame>
  );
}
