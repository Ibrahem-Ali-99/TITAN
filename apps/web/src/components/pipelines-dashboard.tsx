"use client";

import { useEffect, useState } from "react";

import { PipelineDag, type DagStage } from "@/components/showcase/pipeline-dag";
import { CopyId, DataTable, Empty, ErrorState, LoadingState, PageHeader, Panel, ScopeBar, StatusBadge, StatusPill, Td, TechnicalDetails, Th } from "@/components/ui/ops";
import { ApiError, getJson } from "@/lib/api";
import { formatJobName, formatPublicationSummary } from "@/lib/presentation/format";
import { SHOWCASE_MODE, refreshIntervalMs } from "@/lib/showcase";
import type { LakeStatus, WarehouseStatus } from "@/lib/types";
import { classifyRun, formatCount, formatDuration, formatUtc, hasLaterSuccess } from "@/lib/utils";

export function PipelinesDashboard() {
  const [status, setStatus] = useState<LakeStatus | null>(null);
  const [warehouse, setWarehouse] = useState<WarehouseStatus | null>(null);
  const [qualityStatus, setQualityStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await getJson<LakeStatus>("/api/v1/lake/status");
        let nextWarehouse: WarehouseStatus | null = null;
        let nextQualityStatus: string | null = null;
        try {
          nextWarehouse = await getJson<WarehouseStatus>("/api/v1/warehouse/status");
        } catch {
          nextWarehouse = null;
        }
        if (nextWarehouse?.warehouse_publication_id) {
          try {
            const qualityRuns = await getJson<{ runs: { status: string; warehouse_publication_id: string }[] }>(
              "/api/v1/quality/runs?limit=30",
            );
            const matched = qualityRuns.runs.find(
              (run) => run.warehouse_publication_id === nextWarehouse?.warehouse_publication_id,
            );
            nextQualityStatus = matched?.status ?? null;
          } catch {
            nextQualityStatus = null;
          }
        }
        if (!cancelled) {
          setStatus(next);
          setWarehouse(nextWarehouse);
          setQualityStatus(nextQualityStatus);
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : "The API request failed.");
      } finally { if (!cancelled) setLoading(false); }
    }
    void load();
    const interval = refreshIntervalMs(15000);
    const timer = interval ? window.setInterval(() => void load(), interval) : null;
    return () => { cancelled = true; if (timer) window.clearInterval(timer); };
  }, []);

  if (loading) return <LoadingState label="Loading recorded publications…" />;
  if (!status) return <ErrorState title="Pipelines unavailable" detail={error} />;

  const current = status.current_publication;
  const runs = warehouse?.recent_runs ?? [];
  const durations = runs.map((run) => run.duration_ms).filter((duration): duration is number => duration !== null).sort((a, b) => a - b);
  const median = durations.length ? durations[Math.floor(durations.length / 2)] : null;
  const classifiedRuns = runs.map((run) => ({ run, view: classifyRun({ ...run, recovered: hasLaterSuccess(run, runs) }) }));
  const failed = classifiedRuns.filter(({ view }) => view.label === "Failed").length;
  const running = classifiedRuns.filter(({ view }) => view.label === "Running").length;
  const stale = classifiedRuns.filter(({ view }) => view.label === "Stale").length;
  const succeeded = classifiedRuns.filter(({ view }) => view.label === "Succeeded" || view.label === "Recovered").length;
  const bronze = status.spark_jobs.find((job) => job.job_name.toLowerCase().includes("bronze"));
  const silver = status.spark_jobs.find((job) => job.job_name.toLowerCase().includes("silver"));
  const feature = status.spark_jobs.find((job) => job.job_name.toLowerCase().includes("feature"));
  const dagVariant = (state: string): DagStage["variant"] => {
    const value = state.toLowerCase();
    if (["ready", "succeeded", "success", "healthy"].includes(value)) return "done";
    if (["running", "processing"].includes(value)) return "running";
    if (["pending", "stale"].includes(value)) return "pending";
    return "idle";
  };
  const dagStages: DagStage[] = [
    { id: "bronze", title: "Bronze ingest", subtitle: "Kafka → Parquet lake", state: bronze?.display_state ?? bronze?.state ?? "pending", variant: dagVariant(bronze?.display_state ?? bronze?.state ?? "pending") },
    { id: "silver", title: "Silver curation", subtitle: "Commerce dispositions", state: silver?.display_state ?? (current ? "ready" : "pending"), variant: dagVariant(silver?.display_state ?? (current ? "ready" : "pending")) },
    { id: "warehouse", title: "Warehouse publish", subtitle: "ClickHouse + dbt", state: warehouse?.ready ? "ready" : "pending", variant: dagVariant(warehouse?.ready ? "ready" : "pending") },
    {
      id: "quality",
      title: "Quality gate",
      subtitle: "Blocks warehouse serve until passed",
      state: qualityStatus ?? (warehouse?.ready ? "passed" : "pending"),
      variant: dagVariant(qualityStatus === "passed" || (!qualityStatus && warehouse?.ready) ? "passed" : qualityStatus ? qualityStatus : "pending"),
    },
    { id: "ml", title: "ML features", subtitle: "Forecasting inputs", state: feature?.display_state ?? "not recorded", variant: dagVariant(feature?.display_state ?? "idle") },
  ];
  const measuredDurations = runs.map((run) => run.duration_ms).filter((duration): duration is number => duration !== null);
  const maxDuration = measuredDurations.length ? Math.max(...measuredDurations) : 1;
  const statusTone = (state: string): "ok" | "warn" | "bad" | "info" | "neutral" => {
    const value = state.toLowerCase();
    if (["ready", "succeeded", "success", "healthy"].includes(value)) return "ok";
    if (["failed", "error"].includes(value)) return "bad";
    if (["running", "processing"].includes(value)) return "info";
    if (["pending", "stale"].includes(value)) return "warn";
    return "neutral";
  };

  const publicationLabel = formatPublicationSummary(warehouse?.warehouse_publication_id, {
    recordedAt: warehouse?.published_at,
    kind: "warehouse",
  });

  return (
    <div className="pipelines-page">
      <PageHeader
        breadcrumb="Pipelines"
        title="Pipelines"
        description="Trace processing stages and recorded orchestration evidence"
        aside={<StatusPill tone={warehouse?.ready ? "ok" : "warn"}>{warehouse?.ready ? "Published" : "Not serving"}</StatusPill>}
      />
      {error ? <p className="prototype-note"><span>⚠ The latest refresh failed. {error}</span></p> : null}
      <section className="pipeline-layout" aria-label="Pipeline execution workspace">
        <Panel title="Execution graph" detail="Publication path with recorded stage state" action={<StatusPill tone={warehouse?.ready ? "ok" : "warn"}>{warehouse?.ready ? "Serving" : "Pending"}</StatusPill>}>
          <PipelineDag stages={dagStages} />
          <div className="pipeline-run-lane" aria-label="Run duration highlights">
            {runs.slice(0, 5).map((run) => {
              const view = classifyRun({ ...run, recovered: hasLaterSuccess(run, runs) });
              const width =
                run.duration_ms !== null ? Math.max(8, Math.min(100, (run.duration_ms / maxDuration) * 100)) : null;
              return (
                <div className="pipeline-run-row" key={run.id}>
                  <span className="font-mono text-xs">{formatUtc(run.started_at).slice(5, 16)}</span>
                  <div>
                    <b>{formatJobName(run.job_name)}</b>
                    {width !== null ? (
                      <div className="run-bar" aria-hidden>
                        <i style={{ width: `${width}%` }} />
                      </div>
                    ) : (
                      <span className="run-bar-note">No duration recorded</span>
                    )}
                  </div>
                  <StatusBadge tone={view.tone}>{view.label}</StatusBadge>
                  <span>{formatDuration(run.duration_ms)}</span>
                </div>
              );
            })}
            {!runs.length ? <Empty>No execution samples in this snapshot.</Empty> : null}
          </div>
        </Panel>
      </section>
      <section className="monitor-slo-strip" aria-label="Execution summary">
        <article><span>Running</span><b>{formatCount(running)}</b><small>recorded</small></article>
        <article><span>Succeeded</span><b>{formatCount(succeeded)}</b><small>including recovered</small></article>
        <article><span>Failed</span><b>{formatCount(failed)}</b><small>{stale} stale</small></article>
        <article><span>Median duration</span><b>{formatDuration(median)}</b><small>{durations.length} samples</small></article>
      </section>
      <div className="two-col lower">
        <Panel title="Execution history" detail="Dagster and warehouse run history">
          {runs.length ? <DataTable label="Pipeline execution history"><thead><tr><Th>Started UTC</Th><Th>Job</Th><Th>State</Th><Th>Duration</Th></tr></thead><tbody>{runs.map((run) => { const view = classifyRun({ ...run, recovered: hasLaterSuccess(run, runs) }); return <tr key={run.id}><Td className="font-mono text-xs">{formatUtc(run.started_at)}</Td><Td>{formatJobName(run.job_name)}</Td><Td><StatusBadge tone={view.tone}>{view.label}</StatusBadge></Td><Td>{formatDuration(run.duration_ms)}</Td></tr>; })}</tbody></DataTable> : <Empty>No warehouse or Dagster attempt is in the returned page.</Empty>}
        </Panel>
        <Panel title="Publication lineage" detail="Identifiers are from the active API response" action={SHOWCASE_MODE ? <StatusPill tone="info">Recorded snapshot</StatusPill> : <a className="text-btn" href="http://localhost:3002" target="_blank" rel="noreferrer">Open Dagster</a>}>
          <div className="lineage-flow"><div className="lineage-node"><span>01</span><b>Silver publication</b><small>{current ? <CopyId value={current.publication_id} /> : "None"}</small></div><i className="lineage-connector" aria-hidden>→</i><div className="lineage-node"><span>02</span><b>Warehouse</b><small>{warehouse?.warehouse_publication_id ? <CopyId value={warehouse.warehouse_publication_id} /> : "None"}</small></div><i className="lineage-connector" aria-hidden>→</i><div className="lineage-node"><span>03</span><b>Serving</b><small>{warehouse?.ready ? "Validated" : "Not ready"}</small></div></div>
          <div className="freshness"><span>Publication summary</span><b>{publicationLabel}</b><span className="progress" /></div>
        </Panel>
      </div>
      <ScopeBar>Earlier failures stay available without replacing the active publication.</ScopeBar>
      <TechnicalDetails summary="Full attempt history and state detail">{runs.length ? <div className="meta-list">{runs.slice(0, 8).map((run) => <div key={`detail-${run.id}`}><span>{formatJobName(run.job_name)}</span><b><StatusPill tone={statusTone(run.state)}>{run.state}</StatusPill> {run.detail ?? run.error_detail ?? "No additional detail"}</b></div>)}</div> : <Empty>No attempt detail is available.</Empty>}</TechnicalDetails>
    </div>
  );
}
