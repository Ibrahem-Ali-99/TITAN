"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import "@/components/pages/overview/overview-page.css";

import { ActivityChart } from "@/components/ui/charts";
import {
  CopyId,
  DataTable,
  Empty,
  ErrorState,
  LoadingState,
  Notice,
  PageHeader,
  ScopeBar,
  StatusPill,
  Td,
  TechnicalDetails,
  Th,
} from "@/components/ui/ops";
import { PipelineFlow } from "@/components/showcase/pipeline-flow";
import type { ArchNode } from "@/components/showcase/architecture-map";
import { ApiError, getJson, healthReadyPath } from "@/lib/api";
import { loadShowcaseManifest, SHOWCASE_MODE, refreshIntervalMs } from "@/lib/showcase";
import {
  formatDisposition,
  formatJobName,
  formatPublicationSummary,
  formatServiceName,
} from "@/lib/presentation/format";
import type { HealthReady, IngestionStats, LakeStatus, RecentEvent, RecentEventsResponse, WarehouseStatus } from "@/lib/types";
import { formatCount, formatMoney, formatUtc } from "@/lib/utils";

const REFRESH_MS = 5000;

const EXPLORE = [
  { href: "/streaming", label: "Play event stream", detail: "Recorded replay · 800 events" },
  { href: "/pipelines", label: "Trace publications", detail: "Spark → warehouse lineage" },
  { href: "/data-quality", label: "Quality gates", detail: "Blocking checks before serve" },
  { href: "/evidence", label: "Measured results", detail: "Repository benchmarks" },
] as const;

type QualityRun = {
  run_id: string;
  status: string;
  warehouse_publication_id: string;
  failure_count: number;
  injected: string | null;
  finished_at: string | null;
};

type Snapshot = {
  ready: HealthReady;
  stats: IngestionStats;
  recent: RecentEventsResponse;
  lake: LakeStatus | null;
  warehouse: WarehouseStatus | null;
  warehouseError: string | null;
  quality: QualityRun | null;
  lag: { available: boolean; total: number | null; detail: string } | null;
  serving: string | null;
  fetchedAt: string;
};

export function OverviewDashboard() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<"ingested" | "disposition">("ingested");
  const [showcaseMeta, setShowcaseMeta] = useState<{ recordedAt: string; publicationId: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load(isInitial: boolean) {
      try {
        const overviewResults = await Promise.allSettled([
          getJson<HealthReady>(healthReadyPath()),
          getJson<IngestionStats>("/api/v1/ingestion/stats"),
          getJson<RecentEventsResponse>("/api/v1/events/recent?limit=20"),
        ] as const);
        const readyResult = overviewResults[0];
        const statsResult = overviewResults[1];
        const recentResult = overviewResults[2];
        if (readyResult.status !== "fulfilled" || statsResult.status !== "fulfilled") {
          throw new ApiError("The readiness or ingestion response was unavailable.", 503);
        }
        const ready = readyResult.value;
        const stats = statsResult.value;
        const recent = recentResult.status === "fulfilled" ? recentResult.value : { items: [], limit: 20, returned: 0 };
        let warehouse: WarehouseStatus | null = null;
        let lake: LakeStatus | null = null;
        let warehouseError: string | null = null;
        let quality: QualityRun | null = null;
        let lag: Snapshot["lag"] = null;
        let serving: string | null = null;
        try {
          const monitor = await getJson<{
            ingestion_lag: { available: boolean; total_lag: number | null; detail: string };
            model_serving: string | null;
          }>("/api/v1/monitoring/overview");
          lag = {
            available: monitor.ingestion_lag.available,
            total: monitor.ingestion_lag.total_lag,
            detail: monitor.ingestion_lag.detail,
          };
          serving = monitor.model_serving;
        } catch {
          lag = null;
        }
        try {
          lake = await getJson<LakeStatus>("/api/v1/lake/status");
        } catch {
          lake = null;
        }
        try {
          warehouse = await getJson<WarehouseStatus>("/api/v1/warehouse/status");
        } catch (error) {
          warehouseError = error instanceof ApiError ? error.message : "Warehouse status failed.";
        }
        try {
          const runs = await getJson<{ runs: QualityRun[] }>("/api/v1/quality/runs?limit=30");
          const publication = warehouse?.warehouse_publication_id;
          quality =
            runs.runs.find((run) => publication && run.warehouse_publication_id === publication) ??
            null;
        } catch {
          quality = null;
        }
        if (cancelled) return;
        setSnapshot({ ready, stats, recent, lake, warehouse, warehouseError, quality, lag, serving, fetchedAt: new Date().toISOString() });
        setInitialError(null);
        setRefreshError(null);
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof ApiError ? error.message : "The API request failed.";
        if (isInitial) setInitialError(message);
        else setRefreshError(message);
      } finally {
        if (!cancelled && isInitial) setLoading(false);
      }
    }
    void load(true);
    if (SHOWCASE_MODE) {
      void loadShowcaseManifest()
        .then((manifest) => {
          if (!cancelled) {
            setShowcaseMeta({
              recordedAt: manifest.recorded_at,
              publicationId: manifest.publication.warehouse_publication_id,
            });
          }
        })
        .catch(() => undefined);
    }
    const interval = refreshIntervalMs(REFRESH_MS);
    const timer = interval ? window.setInterval(() => void load(false), interval) : null;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, []);

  const events = useMemo(() => {
    const items = [...(snapshot?.recent.items ?? [])];
    items.sort((left, right) =>
      sort === "disposition" ? left.disposition.localeCompare(right.disposition) : right.ingested_at.localeCompare(left.ingested_at),
    );
    return items;
  }, [snapshot, sort]);

  if (loading) return <LoadingState label="Loading persisted ingestion state…" />;
  if (!snapshot) return <ErrorState title="Overview unavailable" detail={initialError} />;

  const { stats, warehouse, quality, lag } = snapshot;
  const activity = stats.recent_activity.map((point) => ({
    label: formatUtc(point.minute).slice(11, 16),
    persisted: point.persisted_events,
  }));
  const current = snapshot.lake?.current_publication;
  const latestRuns = warehouse?.recent_runs ?? [];
  const serviceState = (name: string) => snapshot.ready.checks[name] ?? "unavailable";
  const archTone = (state: string): ArchNode["tone"] => {
    const normalized = state.toLowerCase();
    if (["ok", "ready", "succeeded", "running", "healthy", "observed", "configured", "recorded"].includes(normalized)) {
      return normalized === "running" ? "info" : "ok";
    }
    if (["pending", "stale", "not measured", "unavailable"].includes(normalized)) return "warn";
    return "neutral";
  };
  const archNodes: ArchNode[] = [
    { id: "kafka", label: "Kafka", detail: "Synthetic & REST transport", state: snapshot.lag?.available ? "observed" : "not measured", tone: archTone(snapshot.lag?.available ? "observed" : "not measured"), href: "/streaming" },
    { id: "pg", label: "PostgreSQL", detail: "Durable commerce evidence", state: serviceState("postgres"), tone: archTone(serviceState("postgres")) },
    { id: "minio", label: "MinIO", detail: "Parquet object lake", state: snapshot.lake ? "configured" : "not measured", tone: archTone(snapshot.lake ? "configured" : "not measured"), href: "/pipelines" },
    { id: "bronze", label: "Spark Bronze", detail: "Raw event layer", state: snapshot.lake?.spark_jobs.find((job) => job.job_name.toLowerCase().includes("bronze"))?.display_state ?? "unavailable", tone: archTone(snapshot.lake?.spark_jobs.find((job) => job.job_name.toLowerCase().includes("bronze"))?.display_state ?? "unavailable") },
    { id: "silver", label: "Spark Silver", detail: "Curated commerce model", state: current ? "ready" : "pending", tone: archTone(current ? "ready" : "pending") },
    { id: "ch", label: "ClickHouse", detail: "Published warehouse", state: warehouse?.ready ? "ready" : "pending", tone: archTone(warehouse?.ready ? "ready" : "pending"), href: "/warehouse" },
    { id: "dbt", label: "dbt + gates", detail: "Serving models & quality", state: latestRuns.some((run) => run.job_name === "warehouse_models" && run.state === "succeeded") ? "ready" : "recorded", tone: archTone("recorded"), href: "/data-quality" },
  ];
  const toneFor = (state: string): "ok" | "warn" | "info" | "neutral" => {
    const normalized = state.toLowerCase();
    if (["ok", "ready", "succeeded", "running", "healthy"].includes(normalized)) return "ok";
    if (["warn", "pending", "stale", "failed", "unavailable"].includes(normalized)) return "warn";
    return "neutral";
  };
  const recordedAt = showcaseMeta?.recordedAt ?? null;
  const publicationLabel = formatPublicationSummary(warehouse?.warehouse_publication_id ?? showcaseMeta?.publicationId, {
    recordedAt,
    kind: "warehouse",
  });

  return (
    <div className="overview-page">
      <PageHeader
        breadcrumb="Overview"
        title="Overview"
        description={SHOWCASE_MODE ? "Recorded operations snapshot of the TITAN data platform" : "Real-time intelligence across your data infrastructure"}
        aside={
          <StatusPill tone={warehouse?.ready ? "ok" : "warn"}>
            {SHOWCASE_MODE ? "Recorded snapshot" : warehouse?.ready ? "Serving ready" : "Warehouse pending"}
          </StatusPill>
        }
      />

      {SHOWCASE_MODE ? (
        <section className="overview-page__intro" aria-label="TITAN platform introduction">
          <p className="overview-page__intro-lead">
            <strong>Evidence-backed commerce intelligence.</strong> Durable PostgreSQL dispositions, a versioned lake
            publication, and quality-gated ClickHouse serving — explore pipelines, replay events, and measured engineering
            evidence without live infrastructure.
          </p>
          <p className="overview-page__meta">
            {recordedAt ? `Recorded ${formatUtc(recordedAt)} UTC` : "Recorded snapshot"}
            {" · "}
            {publicationLabel}
          </p>
          <div className="overview-page__explore">
            {EXPLORE.map((item) => (
              <Link key={item.href} href={item.href}>
                <b>{item.label}</b>
                <span>{item.detail}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {refreshError ? <Notice>The latest refresh failed. Figures below are the previous response. {refreshError}</Notice> : null}

      <section className="overview-page__kpis" aria-labelledby="overview-kpis-title">
        <h2 className="overview-page__section-title" id="overview-kpis-title">
          Operational snapshot
        </h2>
        <ul className="overview-page__kpi-list">
          <li>
            <article>
              <span>Published orders</span>
              <b>{formatCount(warehouse?.order_count)}</b>
              <small>Active warehouse snapshot after quality gate</small>
            </article>
          </li>
          <li>
            <article>
              <span>Payments accepted</span>
              <b>{formatCount(stats.accepted_payments)}</b>
              <small>Idempotent ingestion dispositions (not the same as published orders)</small>
            </article>
          </li>
          <li>
            <article>
              <span>Persisted events</span>
              <b>{formatCount(stats.persisted_events)}</b>
              <small>Durable commerce_events rows backing the stream below</small>
            </article>
          </li>
        </ul>
      </section>

      <section className="overview-page__pipeline" aria-labelledby="overview-pipeline-title">
        <div className="overview-page__pipeline-head">
          <div>
            <h2 id="overview-pipeline-title">Commerce data pipeline</h2>
            <p>Transport → durable store → lake publication → warehouse serving</p>
          </div>
          <StatusPill tone={warehouse?.ready ? "ok" : "warn"}>{warehouse?.ready ? "Serving" : "Pending"}</StatusPill>
        </div>
        <PipelineFlow nodes={archNodes} publicationId={warehouse?.warehouse_publication_id} recordedAt={recordedAt} />
      </section>

      <section className="overview-page__analytics" aria-labelledby="overview-analytics-title">
        <h2 className="overview-page__section-title" id="overview-analytics-title">
          Throughput, revenue &amp; health
        </h2>
        <div className="overview-page__analytics-grid">
          <div className="overview-page__card overview-page__card--throughput">
            <div className="overview-page__card-head">
              <div>
                <h3>Event throughput</h3>
                <p>Persisted events per observed minute bucket</p>
              </div>
              <StatusPill tone="info">UTC · recorded</StatusPill>
            </div>
            <div className="overview-page__card-body overview-page__chart-body">
              {activity.length ? (
                <ActivityChart points={activity} compact />
              ) : (
                <div className="chart-empty" role="status">
                  <strong>No persisted events in this window</strong>
                  <span>Recent events remain available in the table below.</span>
                </div>
              )}
            </div>
          </div>

          <div className="overview-page__card">
            <div className="overview-page__card-head">
              <div>
                <h3>Revenue by currency</h3>
                <p>Published snapshot totals</p>
              </div>
            </div>
            <div className="overview-page__card-body overview-page__revenue">
              {warehouse?.ready && Object.entries(warehouse.accepted_revenue).length ? (
                Object.entries(warehouse.accepted_revenue).map(([currency, amount], index) => (
                  <div className="overview-page__revenue-row" key={currency}>
                    <span className={`currency c${index % 3}`}>{currency}</span>
                    <div className="overview-page__revenue-copy">
                      <b>{formatMoney(amount, currency)}</b>
                      <small>Accepted revenue in snapshot</small>
                    </div>
                  </div>
                ))
              ) : (
                <Empty>{snapshot.warehouseError ?? warehouse?.reason ?? "No published revenue is available."}</Empty>
              )}
            </div>
          </div>

          <div className="overview-page__card">
            <div className="overview-page__card-head">
              <div>
                <h3>Quality &amp; orchestration</h3>
                <p>Gate outcome and recent runs</p>
              </div>
            </div>
            <div className="overview-page__card-body">
              <div className="overview-page__quality">
                <div>
                  <span>Quality gate</span>
                  <b>{quality?.status === "passed" ? "Passed" : quality ? formatDisposition(quality.status) : "N/A"}</b>
                </div>
                <div>
                  <span>Quarantined</span>
                  <b>{formatCount(stats.quarantined_records)}</b>
                </div>
                <div>
                  <span>Logical orders</span>
                  <b>{formatCount(stats.logical_orders)}</b>
                </div>
              </div>
              <div className="overview-page__runs">
                {latestRuns.slice(0, 3).map((run) => (
                  <div className="overview-page__run" key={run.id}>
                    <div>
                      {formatJobName(run.job_name)}
                      <small>{formatUtc(run.started_at)}</small>
                    </div>
                    <StatusPill tone={toneFor(run.state)}>{formatDisposition(run.state)}</StatusPill>
                  </div>
                ))}
                {!latestRuns.length ? <Empty>No pipeline activity recorded.</Empty> : null}
              </div>
            </div>
          </div>

          <div className="overview-page__card">
            <div className="overview-page__card-head">
              <div>
                <h3>Platform health</h3>
                <p>
                  {Object.values(snapshot.ready.checks).filter((state) => state === "ok").length}/
                  {Object.keys(snapshot.ready.checks).length || 0} readiness checks passing
                </p>
              </div>
            </div>
            <div className="overview-page__card-body">
              <div className="overview-page__health">
                {Object.entries(snapshot.ready.checks).map(([name, state]) => (
                  <span key={name}>
                    {formatServiceName(name)} · {state === "ok" ? "Healthy" : formatDisposition(state)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <TechnicalDetails summary={`Recent persisted events (${events.length})`}>
        <label className="table-tools" style={{ display: "block", marginBottom: 12 }}>
          <select aria-label="Sort recent events" value={sort} onChange={(event) => setSort(event.target.value as "ingested" | "disposition")}>
            <option value="ingested">Ingested time</option>
            <option value="disposition">Disposition</option>
          </select>
        </label>
        {events.length ? (
          <DataTable label="Recent persisted events">
            <thead>
              <tr>
                <Th>Ingested UTC</Th>
                <Th>Order</Th>
                <Th>Disposition</Th>
                <Th>Amount</Th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <EventRow key={event.event_id} event={event} />
              ))}
            </tbody>
          </DataTable>
        ) : (
          <Empty>No events have been persisted yet.</Empty>
        )}
      </TechnicalDetails>

      <ScopeBar>
        Persisted events and published snapshots are distinct. Logical orders {formatCount(stats.logical_orders)}. Lag{" "}
        {lag?.available ? formatCount(lag.total) : "unavailable"}.
      </ScopeBar>
      <TechnicalDetails summary="Publication identifiers">
        <p>Warehouse <CopyId value={warehouse?.warehouse_publication_id ?? null} /></p>
        <p>Silver <CopyId value={warehouse?.silver_publication_id ?? null} /></p>
      </TechnicalDetails>
    </div>
  );
}

function EventRow({ event }: { event: RecentEvent }) {
  return (
    <tr>
      <Td className="font-mono text-xs">{formatUtc(event.ingested_at)}</Td>
      <Td className="font-mono text-xs">{event.order_id ?? "—"}</Td>
      <Td>{formatDisposition(event.disposition)}</Td>
      <Td className="font-mono text-xs">{event.currency && event.total_amount ? formatMoney(event.total_amount, event.currency) : "—"}</Td>
    </tr>
  );
}
