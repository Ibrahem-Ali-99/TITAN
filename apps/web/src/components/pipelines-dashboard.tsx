"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";

import { PageFrame, PageSection } from "@/components/page-frame";
import { PipelineDag, type DagStage } from "@/components/showcase/pipeline-dag";
import { StatusBadge, statusToneFromState, type StatusTone } from "@/components/status-badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CopyId } from "@/components/copy-id";
import { ApiError, getJson } from "@/lib/api";
import { formatJobName, formatPublicationSummary } from "@/lib/presentation/format";
import { SHOWCASE_MODE, refreshIntervalMs } from "@/lib/showcase";
import type { LakeStatus, WarehouseStatus } from "@/lib/types";
import { classifyRun, formatCount, formatDuration, formatUtc, hasLaterSuccess } from "@/lib/utils";

function runToneToStatus(tone: "ok" | "warn" | "bad" | "neutral"): StatusTone {
  return tone;
}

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
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    const interval = refreshIntervalMs(15000);
    const timer = interval ? window.setInterval(() => void load(), interval) : null;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, []);

  const runs = useMemo(() => warehouse?.recent_runs ?? [], [warehouse?.recent_runs]);
  const classifiedRuns = useMemo(
    () => runs.map((run) => ({ run, view: classifyRun({ ...run, recovered: hasLaterSuccess(run, runs) }) })),
    [runs],
  );

  const durations = useMemo(
    () =>
      runs
        .map((run) => run.duration_ms)
        .filter((duration): duration is number => duration !== null)
        .sort((a, b) => a - b),
    [runs],
  );

  const median = durations.length ? durations[Math.floor(durations.length / 2)] : null;
  const failed = classifiedRuns.filter(({ view }) => view.label === "Failed").length;
  const running = classifiedRuns.filter(({ view }) => view.label === "Running").length;
  const stale = classifiedRuns.filter(({ view }) => view.label === "Stale").length;
  const succeeded = classifiedRuns.filter(
    ({ view }) => view.label === "Succeeded" || view.label === "Recovered",
  ).length;

  const measuredDurations = runs
    .map((run) => run.duration_ms)
    .filter((duration): duration is number => duration !== null);
  const maxDuration = measuredDurations.length ? Math.max(...measuredDurations) : 1;

  const dagStages: DagStage[] = useMemo(() => {
    if (!status) return [];
    const current = status.current_publication;
    const bronze = status.spark_jobs.find((job) => job.job_name.toLowerCase().includes("bronze"));
    const silver = status.spark_jobs.find((job) => job.job_name.toLowerCase().includes("silver"));
    const feature = status.spark_jobs.find((job) => job.job_name.toLowerCase().includes("feature"));
    const dagVariant = (state: string): DagStage["variant"] => {
      const value = state.toLowerCase();
      if (["ready", "succeeded", "success", "healthy", "passed"].includes(value)) return "done";
      if (["running", "processing"].includes(value)) return "running";
      if (["pending", "stale"].includes(value)) return "pending";
      return "idle";
    };
    return [
      {
        id: "bronze",
        title: "Bronze ingest",
        subtitle: "Kafka → Parquet lake",
        state: bronze?.display_state ?? bronze?.state ?? "pending",
        variant: dagVariant(bronze?.display_state ?? bronze?.state ?? "pending"),
      },
      {
        id: "silver",
        title: "Silver curation",
        subtitle: "Commerce dispositions",
        state: silver?.display_state ?? (current ? "ready" : "pending"),
        variant: dagVariant(silver?.display_state ?? (current ? "ready" : "pending")),
      },
      {
        id: "warehouse",
        title: "Warehouse publish",
        subtitle: "ClickHouse + dbt",
        state: warehouse?.ready ? "ready" : "pending",
        variant: dagVariant(warehouse?.ready ? "ready" : "pending"),
      },
      {
        id: "quality",
        title: "Quality gate",
        subtitle: "Blocks warehouse serve until passed",
        state: qualityStatus ?? (warehouse?.ready ? "passed" : "pending"),
        variant: dagVariant(
          qualityStatus === "passed" || (!qualityStatus && warehouse?.ready)
            ? "passed"
            : qualityStatus
              ? qualityStatus
              : "pending",
        ),
      },
      {
        id: "ml",
        title: "ML features",
        subtitle: "Forecasting inputs",
        state: feature?.display_state ?? "not recorded",
        variant: dagVariant(feature?.display_state ?? "idle"),
      },
    ];
  }, [status, warehouse, qualityStatus]);

  if (loading) {
    return (
      <div className="@container/main flex flex-1 flex-col gap-4 py-4 md:gap-6 md:py-6">
        <div className="grid gap-4 px-4 lg:px-6 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton className="h-28 rounded-xl" key={index} />
          ))}
        </div>
        <Skeleton className="mx-4 h-64 rounded-xl lg:mx-6" />
      </div>
    );
  }

  if (!status) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <Alert variant="destructive">
          <AlertTitle>Pipelines unavailable</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const current = status.current_publication;
  const publicationLabel = formatPublicationSummary(warehouse?.warehouse_publication_id, {
    recordedAt: warehouse?.published_at,
    kind: "warehouse",
  });

  return (
    <PageFrame
      title="Pipelines"
      description="Trace processing stages and recorded orchestration evidence"
      aside={
        <StatusBadge tone={warehouse?.ready ? "ok" : "warn"}>
          {warehouse?.ready ? "Published" : "Not serving"}
        </StatusBadge>
      }
    >
      {error ? (
        <PageSection>
          <Alert>
            <AlertTitle>Refresh delayed</AlertTitle>
            <AlertDescription>The latest refresh failed. {error}</AlertDescription>
          </Alert>
        </PageSection>
      ) : null}

      <PageSection>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard label="Running" value={formatCount(running)} footnote="recorded attempts" />
          <SummaryCard label="Succeeded" value={formatCount(succeeded)} footnote="including recovered" />
          <SummaryCard label="Failed" value={formatCount(failed)} footnote={`${formatCount(stale)} stale`} />
          <SummaryCard
            label="Median duration"
            value={formatDuration(median)}
            footnote={`${formatCount(durations.length)} samples`}
          />
        </div>
      </PageSection>

      <PageSection>
        <Card>
          <CardHeader>
            <CardTitle>Execution graph</CardTitle>
            <CardDescription>Publication path with recorded stage state</CardDescription>
            <CardAction>
              <StatusBadge tone={warehouse?.ready ? "ok" : "warn"}>
                {warehouse?.ready ? "Serving" : "Pending"}
              </StatusBadge>
            </CardAction>
          </CardHeader>
          <div className="flex flex-col gap-6 px-6 pb-6">
            <PipelineDag stages={dagStages} />
            <div className="space-y-3" aria-label="Run duration highlights">
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Recent durations</p>
              {runs.slice(0, 5).map((run) => {
                const view = classifyRun({ ...run, recovered: hasLaterSuccess(run, runs) });
                const width =
                  run.duration_ms !== null ? Math.max(8, Math.min(100, (run.duration_ms / maxDuration) * 100)) : null;
                return (
                  <div
                    className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-3 text-sm"
                    key={run.id}
                  >
                    <span className="text-muted-foreground font-mono text-xs">
                      {formatUtc(run.started_at).slice(5, 16)}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-medium">{formatJobName(run.job_name)}</p>
                      {width !== null ? (
                        <div className="bg-muted h-2 overflow-hidden rounded-full">
                          <div
                            className="bg-primary h-full rounded-full transition-all"
                            style={{ width: `${width}%` }}
                            aria-hidden
                          />
                        </div>
                      ) : (
                        <p className="text-muted-foreground text-xs">No duration recorded</p>
                      )}
                    </div>
                    <StatusBadge tone={runToneToStatus(view.tone)}>{view.label}</StatusBadge>
                    <span className="text-muted-foreground tabular-nums text-xs">{formatDuration(run.duration_ms)}</span>
                  </div>
                );
              })}
              {!runs.length ? (
                <p className="text-muted-foreground py-4 text-center text-sm">No execution samples in this snapshot.</p>
              ) : null}
            </div>
          </div>
        </Card>
      </PageSection>

      <PageSection>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Execution history</CardTitle>
              <CardDescription>Dagster and warehouse run history</CardDescription>
            </CardHeader>
            <div className="px-6 pb-6">
              {runs.length ? (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Started UTC</TableHead>
                        <TableHead>Job</TableHead>
                        <TableHead>State</TableHead>
                        <TableHead className="text-right">Duration</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {runs.map((run) => {
                        const view = classifyRun({ ...run, recovered: hasLaterSuccess(run, runs) });
                        return (
                          <TableRow key={run.id}>
                            <TableCell className="font-mono text-xs whitespace-nowrap">
                              {formatUtc(run.started_at)}
                            </TableCell>
                            <TableCell>{formatJobName(run.job_name)}</TableCell>
                            <TableCell>
                              <StatusBadge tone={runToneToStatus(view.tone)}>{view.label}</StatusBadge>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{formatDuration(run.duration_ms)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  No warehouse or Dagster attempt is in the returned page.
                </p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Publication lineage</CardTitle>
              <CardDescription>Identifiers from the active API response</CardDescription>
              <CardAction>
                {SHOWCASE_MODE ? (
                  <StatusBadge tone="info">Recorded snapshot</StatusBadge>
                ) : (
                  <Button variant="outline" size="sm" asChild>
                    <a href="http://localhost:3002" target="_blank" rel="noreferrer">
                      Open Dagster
                      <ExternalLink className="ml-1 size-3.5" />
                    </a>
                  </Button>
                )}
              </CardAction>
            </CardHeader>
            <div className="space-y-4 px-6 pb-6">
              <ol className="space-y-3 text-sm">
                <LineageStep
                  index="01"
                  title="Silver publication"
                  detail={current ? <CopyId value={current.publication_id} /> : "None"}
                />
                <LineageStep
                  index="02"
                  title="Warehouse"
                  detail={
                    warehouse?.warehouse_publication_id ? (
                      <CopyId value={warehouse.warehouse_publication_id} />
                    ) : (
                      "None"
                    )
                  }
                />
                <LineageStep
                  index="03"
                  title="Serving"
                  detail={warehouse?.ready ? "Validated" : "Not ready"}
                />
              </ol>
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <span className="text-muted-foreground block text-xs">Publication summary</span>
                <span className="font-medium">{publicationLabel}</span>
              </div>
            </div>
          </Card>
        </div>
      </PageSection>

      <PageSection>
        <Accordion type="single" collapsible className="rounded-lg border px-4">
          <AccordionItem value="attempt-details">
            <AccordionTrigger>Full attempt history and state detail</AccordionTrigger>
            <AccordionContent>
              {runs.length ? (
                <ul className="space-y-3 text-sm">
                  {runs.slice(0, 8).map((run) => (
                    <li className="flex flex-col gap-1 border-b pb-3 last:border-0" key={`detail-${run.id}`}>
                      <span className="text-muted-foreground text-xs">{formatJobName(run.job_name)}</span>
                      <span className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={statusToneFromState(run.state)}>{run.state}</StatusBadge>
                        <span>{run.detail ?? run.error_detail ?? "No additional detail"}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">No attempt detail is available.</p>
              )}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        <p className="text-muted-foreground mt-4 text-xs">
          Earlier failures stay available without replacing the active publication.
        </p>
      </PageSection>
    </PageFrame>
  );
}

function SummaryCard({ label, value, footnote }: { label: string; value: string; footnote: string }) {
  return (
    <Card className="@container/card">
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl font-semibold tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardFooter className="text-muted-foreground text-xs">{footnote}</CardFooter>
    </Card>
  );
}

function LineageStep({
  index,
  title,
  detail,
}: {
  index: string;
  title: string;
  detail: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="text-muted-foreground font-mono text-xs">{index}</span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <div className="text-muted-foreground mt-0.5 text-xs break-all">{detail}</div>
      </div>
    </li>
  );
}