"use client";

import "@/components/showcase/pipeline-flow-theme.css";

import { useEffect, useMemo, useState } from "react";

import { PageFrame } from "@/components/page-frame";
import type { ArchNode } from "@/components/showcase/architecture-map";
import { TitanOverviewPanels } from "@/components/titan-overview-panels";
import { TitanOverviewSectionCards } from "@/components/titan-overview-section-cards";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, getJson, healthReadyPath } from "@/lib/api";
import { loadShowcaseManifest, SHOWCASE_MODE, refreshIntervalMs } from "@/lib/showcase";
import type { HealthReady, IngestionStats, LakeStatus, RecentEventsResponse, WarehouseStatus } from "@/lib/types";
import { formatUtc } from "@/lib/utils";

const REFRESH_MS = 5000;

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
  fetchedAt: string;
};

export function OverviewDashboard() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<"ingested" | "disposition">("ingested");
  const [showcaseMeta, setShowcaseMeta] = useState<{ recordedAt: string } | null>(null);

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
        try {
          const monitor = await getJson<{
            ingestion_lag: { available: boolean; total_lag: number | null; detail: string };
          }>("/api/v1/monitoring/overview");
          lag = {
            available: monitor.ingestion_lag.available,
            total: monitor.ingestion_lag.total_lag,
            detail: monitor.ingestion_lag.detail,
          };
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
            runs.runs.find((run) => publication && run.warehouse_publication_id === publication) ?? null;
        } catch {
          quality = null;
        }
        if (cancelled) return;
        setSnapshot({ ready, stats, recent, lake, warehouse, warehouseError, quality, lag, fetchedAt: new Date().toISOString() });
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
          if (!cancelled) setShowcaseMeta({ recordedAt: manifest.recorded_at });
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

  const archNodes: ArchNode[] = useMemo(() => {
    if (!snapshot) return [];
    const serviceState = (name: string) => snapshot.ready.checks[name] ?? "unavailable";
    const archTone = (state: string): ArchNode["tone"] => {
      const normalized = state.toLowerCase();
      if (["ok", "ready", "succeeded", "running", "healthy", "observed", "configured", "recorded"].includes(normalized)) {
        return normalized === "running" ? "info" : "ok";
      }
      if (["pending", "stale", "not measured", "unavailable"].includes(normalized)) return "warn";
      return "neutral";
    };
    const current = snapshot.lake?.current_publication;
    const latestRuns = snapshot.warehouse?.recent_runs ?? [];
    return [
      {
        id: "kafka",
        label: "Kafka",
        detail: "Synthetic & REST transport",
        state: snapshot.lag?.available ? "observed" : "not measured",
        tone: archTone(snapshot.lag?.available ? "observed" : "not measured"),
        href: "/streaming",
      },
      { id: "pg", label: "PostgreSQL", detail: "Durable commerce evidence", state: serviceState("postgres"), tone: archTone(serviceState("postgres")) },
      {
        id: "minio",
        label: "MinIO",
        detail: "Parquet object lake",
        state: snapshot.lake ? "configured" : "not measured",
        tone: archTone(snapshot.lake ? "configured" : "not measured"),
        href: "/pipelines",
      },
      {
        id: "bronze",
        label: "Spark Bronze",
        detail: "Raw event layer",
        state: snapshot.lake?.spark_jobs.find((job) => job.job_name.toLowerCase().includes("bronze"))?.display_state ?? "unavailable",
        tone: archTone(snapshot.lake?.spark_jobs.find((job) => job.job_name.toLowerCase().includes("bronze"))?.display_state ?? "unavailable"),
      },
      { id: "silver", label: "Spark Silver", detail: "Curated commerce model", state: current ? "ready" : "pending", tone: archTone(current ? "ready" : "pending") },
      {
        id: "ch",
        label: "ClickHouse",
        detail: "Published warehouse",
        state: snapshot.warehouse?.ready ? "ready" : "pending",
        tone: archTone(snapshot.warehouse?.ready ? "ready" : "pending"),
        href: "/warehouse",
      },
      {
        id: "dbt",
        label: "dbt + gates",
        detail: "Serving models & quality",
        state: latestRuns.some((run) => run.job_name === "warehouse_models" && run.state === "succeeded") ? "ready" : "recorded",
        tone: archTone("recorded"),
        href: "/data-quality",
      },
    ];
  }, [snapshot]);

  if (loading) {
    return (
      <div className="@container/main flex flex-1 flex-col gap-4 py-4 md:gap-6 md:py-6">
        <div className="grid gap-4 px-4 lg:px-6 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton className="h-36 rounded-xl" key={index} />
          ))}
        </div>
        <Skeleton className="mx-4 h-72 rounded-xl lg:mx-6" />
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <Alert variant="destructive">
          <AlertTitle>Overview unavailable</AlertTitle>
          <AlertDescription>{initialError}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const { stats, warehouse, quality } = snapshot;
  const activity = stats.recent_activity.map((point) => ({
    label: formatUtc(point.minute).slice(11, 16),
    persisted: point.persisted_events,
  }));
  const recordedAt = showcaseMeta?.recordedAt ?? null;

  return (
    <PageFrame
      title="Overview"
      titleId="overview-page-title"
      description={
        SHOWCASE_MODE
          ? `Recorded operations snapshot of the TITAN data platform${recordedAt ? ` · ${formatUtc(recordedAt)} UTC` : ""}`
          : "Operational intelligence across ingestion, lake publication, and warehouse serving"
      }
    >
      {refreshError ? (
        <div className="px-4 lg:px-6">
          <Alert>
            <AlertTitle>Refresh delayed</AlertTitle>
            <AlertDescription>Figures below are from the last successful response. {refreshError}</AlertDescription>
          </Alert>
        </div>
      ) : null}

      <TitanOverviewSectionCards
        orderCount={warehouse?.order_count}
        acceptedPayments={stats.accepted_payments}
        persistedEvents={stats.persisted_events}
        quarantinedRecords={stats.quarantined_records}
        warehouseReady={Boolean(warehouse?.ready)}
        qualityStatus={quality?.status ?? null}
      />

      <TitanOverviewPanels
        archNodes={archNodes}
        throughput={activity}
        publicationId={warehouse?.warehouse_publication_id}
        recordedAt={recordedAt}
        revenue={warehouse?.accepted_revenue}
        warehouseReady={Boolean(warehouse?.ready)}
        warehouseError={snapshot.warehouseError}
        qualityStatus={quality?.status ?? null}
        quarantined={stats.quarantined_records}
        logicalOrders={stats.logical_orders}
        runs={warehouse?.recent_runs ?? []}
        checks={snapshot.ready.checks}
        events={events}
        sort={sort}
        onSort={setSort}
        silverPublicationId={warehouse?.silver_publication_id}
      />
    </PageFrame>
  );
}