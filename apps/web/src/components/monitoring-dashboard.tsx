"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Info } from "lucide-react";
import Link from "next/link";

import { PageFrame, PageSection } from "@/components/page-frame";
import { StatusBadge, type StatusTone } from "@/components/status-badge";
import { RunDurationChart } from "@/components/ui/charts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { ApiError, getJson } from "@/lib/api";
import { formatJobName, formatModelName } from "@/lib/presentation/format";
import { SHOWCASE_MODE } from "@/lib/showcase";
import type { WarehouseStatus } from "@/lib/types";
import {
  classifyIncident,
  matchLatest,
  platformHealth,
  summarizeIncidents,
  type Execution,
} from "@/lib/incidents";
import { formatAge, formatDuration, formatUtc } from "@/lib/utils";

type Overview = {
  freshness: { stage: string; observed_at: string | null; age_seconds: number | null; detail: string }[];
  ingestion_lag: { consumer_group: string; available: boolean; total_lag: number | null; detail: string };
  spark_progress: string | null;
  latest_failure: string | null;
  model_serving: string | null;
  admin_auth: string;
};
type Run = {
  id: number;
  job_name: string;
  state: string;
  started_at: string;
  finished_at: string | null;
  duration_ms: number | null;
  detail: string | null;
  error_detail: string | null;
  scope?: string | null;
};

type ServiceRow = {
  name: string;
  status: string;
  metric: string;
  signal: string;
  tone: StatusTone;
};

export function MonitoringDashboard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [warehouse, setWarehouse] = useState<WarehouseStatus | null>(null);
  const [qualityStatus, setQualityStatus] = useState<string | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [jobs, setJobs] = useState<Execution[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [next, history, jobStatus, warehouseStatus, qualityRuns] = await Promise.all([
          getJson<Overview>("/api/v1/monitoring/overview"),
          getJson<{ runs: Run[] }>("/api/v1/monitoring/runs?limit=30"),
          getJson<{ jobs: Execution[] }>("/api/v1/monitoring/jobs").catch(() => null),
          getJson<WarehouseStatus>("/api/v1/warehouse/status").catch(() => null),
          getJson<{ runs: { status: string; warehouse_publication_id: string; finished_at: string | null }[] }>(
            "/api/v1/quality/runs?limit=30",
          ).catch(() => null),
        ]);
        if (!cancelled) {
          setOverview(next);
          setWarehouse(warehouseStatus);
          const matched = warehouseStatus?.warehouse_publication_id
            ? qualityRuns?.runs.find((run) => run.warehouse_publication_id === warehouseStatus.warehouse_publication_id)
            : null;
          setQualityStatus(matched?.status ?? null);
          setRuns(history.runs);
          setJobs(jobStatus?.jobs ?? null);
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : "The API request failed.");
      } finally {
        if (!cancelled) {
          setNow(Date.now());
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => summarizeIncidents(runs, jobs, now), [runs, jobs, now]);

  if (loading) {
    return (
      <PageFrame title="Monitoring" description="Loading infrastructure telemetry…">
        <PageSection className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton className="h-28 rounded-xl" key={index} />
          ))}
        </PageSection>
        <PageSection className="mt-4">
          <Skeleton className="h-72 rounded-xl" />
        </PageSection>
      </PageFrame>
    );
  }

  if (!overview) {
    return (
      <PageFrame title="Monitoring" description="Operational signals with explicit unavailable states.">
        <PageSection>
          <Alert variant="destructive">
            <AlertTitle>Monitoring unavailable</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </PageSection>
      </PageFrame>
    );
  }

  const health = platformHealth({
    warehouseReady: warehouse === null ? null : warehouse.ready,
    activeFailures: summary.active.length,
    latestUnresolved:
      jobs === null || jobs.some((job) => classifyIncident(job, [], job, now).kind !== "succeeded"),
  });
  const durationPoints = runs
    .filter((run) => run.duration_ms !== null)
    .slice(0, 8)
    .reverse()
    .map((run, index) => ({
      label: `${formatJobName(run.job_name).split(" ")[0]} ${index + 1}`,
      job_name: run.job_name,
      run_id: run.id,
      duration_ms: run.duration_ms ?? 0,
    }));

  const services: ServiceRow[] = [
    {
      name: "Kafka consumer",
      status: overview.ingestion_lag.available ? "Healthy" : "Unavailable",
      metric: overview.ingestion_lag.available ? `${overview.ingestion_lag.total_lag ?? 0} lag` : "Unavailable",
      signal: overview.ingestion_lag.available ? "Observed" : "No current signal",
      tone: overview.ingestion_lag.available ? "ok" : "warn",
    },
    {
      name: "Spark checkpoints",
      status: overview.spark_progress ? "Healthy" : "Unavailable",
      metric: overview.spark_progress ? "Report stored" : "Unavailable",
      signal: overview.spark_progress ? "Observed" : "No current signal",
      tone: overview.spark_progress ? "ok" : "warn",
    },
    {
      name: "Warehouse serving",
      status: warehouse?.ready ? "Healthy" : warehouse ? "Stale" : "Unavailable",
      metric: warehouse?.ready ? formatAge(warehouse.freshness_seconds) : "Unavailable",
      signal: warehouse?.published_at ? formatUtc(warehouse.published_at) : "No current signal",
      tone: warehouse?.ready ? "ok" : "warn",
    },
    {
      name: "Quality gate",
      status: qualityStatus === "passed" ? "Healthy" : qualityStatus ? "Failed" : "Unavailable",
      metric: qualityStatus ?? "Unavailable",
      signal: qualityStatus ? "Observed" : "No current signal",
      tone: qualityStatus === "passed" ? "ok" : "bad",
    },
    {
      name: "ML serving",
      status: overview.model_serving ? "Healthy" : "Unavailable",
      metric: overview.model_serving ? formatModelName(overview.model_serving) : "Unavailable",
      signal: overview.model_serving ? "Observed" : "No current signal",
      tone: overview.model_serving ? "ok" : "warn",
    },
    {
      name: "Admin auth",
      status: overview.admin_auth === "enabled" ? "Healthy" : "Configured",
      metric: overview.admin_auth,
      signal: "Configuration",
      tone: "ok",
    },
  ];

  const healthTone: StatusTone =
    health.tone === "ok" ? "ok" : health.tone === "bad" ? "bad" : health.tone === "warn" ? "warn" : "neutral";

  return (
    <PageFrame
      title="Monitoring"
      description={
        SHOWCASE_MODE
          ? "Recorded operational snapshot with explicit unavailable states."
          : "Operational signals with explicit unavailable states."
      }
      aside={<StatusBadge tone={healthTone}>{health.label}</StatusBadge>}
    >
      <PageSection>
        <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:shadow-xs sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Platform</CardDescription>
              <CardTitle className="text-xl tabular-nums">{health.label}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">Readiness evidence</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Latest run</CardDescription>
              <CardTitle className="text-xl tabular-nums">
                {durationPoints.length ? formatDuration(durationPoints.at(-1)?.duration_ms ?? null) : "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">Stored duration</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Consumer lag</CardDescription>
              <CardTitle className="text-xl tabular-nums">
                {overview.ingestion_lag.available ? String(overview.ingestion_lag.total_lag ?? 0) : "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">
              {overview.ingestion_lag.available ? "Measured" : "Unavailable"}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Incidents</CardDescription>
              <CardTitle className="text-xl tabular-nums">{summary.active.length}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">Active evidence</CardContent>
          </Card>
        </div>
      </PageSection>

      <PageSection className="mt-4 flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Service health matrix</CardTitle>
            <CardDescription>
              {SHOWCASE_MODE
                ? "Recorded service signals from the showcase snapshot"
                : "Live infrastructure status and telemetry"}
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Availability</TableHead>
                  <TableHead>Primary metric</TableHead>
                  <TableHead>Last signal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services.map((service) => (
                  <TableRow key={service.name}>
                    <TableCell className="font-medium">{service.name}</TableCell>
                    <TableCell>
                      <StatusBadge tone={service.tone}>{service.status}</StatusBadge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {service.status === "Healthy" ? "current" : "—"}
                    </TableCell>
                    <TableCell
                      className={service.metric === "Unavailable" ? "text-muted-foreground" : "tabular-nums"}
                    >
                      {service.metric}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{service.signal}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader>
              <CardTitle>Pipeline run duration</CardTitle>
              <CardDescription>Recent recorded runs · hover for exact values</CardDescription>
            </CardHeader>
            <CardContent>
              {durationPoints.length ? (
                <RunDurationChart points={durationPoints} />
              ) : (
                <p className="text-muted-foreground text-sm">No run telemetry is stored.</p>
              )}
            </CardContent>
          </Card>
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle>Operational activity</CardTitle>
              <CardDescription>Recent runs · incidents are separate</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {runs.slice(0, 5).map((run) => {
                const incident = classifyIncident(run, runs, matchLatest(run, jobs));
                const label = incident.tone === "bad" ? "Failed" : incident.tone === "warn" ? "Review" : "Recorded";
                const activityTone: StatusTone =
                  incident.tone === "bad" ? "bad" : incident.tone === "warn" ? "warn" : "neutral";
                return (
                  <div className="flex items-start gap-3" key={run.id}>
                    <time
                      className="text-muted-foreground w-16 shrink-0 font-mono text-[11px]"
                      dateTime={run.started_at}
                      title={formatUtc(run.started_at)}
                    >
                      {formatActivityTime(run.started_at)}
                    </time>
                    <div
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${
                        incident.tone === "bad"
                          ? "bg-red-500"
                          : incident.tone === "warn"
                            ? "bg-amber-500"
                            : "bg-muted-foreground/40"
                      }`}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{formatJobName(run.job_name)}</p>
                      <p className="text-muted-foreground text-xs">{activitySummary(run)}</p>
                    </div>
                    <StatusBadge tone={activityTone}>{label}</StatusBadge>
                  </div>
                );
              })}
              {!runs.length ? (
                <p className="text-muted-foreground text-sm">No pipeline activity recorded.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Alert>
          <Info className="size-4" />
          <AlertTitle>How to read monitoring</AlertTitle>
          <AlertDescription>
            Health is current, activity is recorded, and incidents are historical. Missing or stale metrics stay
            labeled unavailable rather than becoming zero.
          </AlertDescription>
        </Alert>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Operational observability tools">
          {SHOWCASE_MODE ? (
            <>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Recorded metrics</CardTitle>
                  <CardDescription>Snapshot from isolated stack</CardDescription>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">/metrics latency fix</CardTitle>
                  <CardDescription>p50 119.4ms → 13.4ms (in-process)</CardDescription>
                </CardHeader>
              </Card>
              <Card className="transition-colors hover:bg-muted/50">
                <Link className="block" href="/evidence">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">Evidence</CardTitle>
                      <ExternalLink className="text-muted-foreground size-4" aria-hidden />
                    </div>
                    <CardDescription>Methodology &amp; limits</CardDescription>
                  </CardHeader>
                </Link>
              </Card>
            </>
          ) : (
            <>
              <Card className="transition-colors hover:bg-muted/50">
                <a className="block" href="http://localhost:3001" target="_blank" rel="noreferrer">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">Grafana</CardTitle>
                      <ExternalLink className="text-muted-foreground size-4" aria-hidden />
                    </div>
                    <CardDescription>Dashboards</CardDescription>
                  </CardHeader>
                </a>
              </Card>
              <Card className="transition-colors hover:bg-muted/50">
                <a className="block" href="http://localhost:9090" target="_blank" rel="noreferrer">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">Prometheus</CardTitle>
                      <ExternalLink className="text-muted-foreground size-4" aria-hidden />
                    </div>
                    <CardDescription>Metrics explorer</CardDescription>
                  </CardHeader>
                </a>
              </Card>
            </>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Active incidents</CardTitle>
            <CardDescription>
              Latest job state per scope · {summary.recovered} recovered · {summary.recoveryUnknown} recovery unknown
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {summary.active.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Job</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Classification</TableHead>
                    <TableHead>Started UTC</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.active.map((job, index) => {
                    const incident = classifyIncident(job, [], job, now);
                    return (
                      <TableRow key={`${job.job_name}-${job.scope ?? ""}-${index}`}>
                        <TableCell>{formatJobName(job.job_name)}</TableCell>
                        <TableCell className="font-mono text-xs">{job.state}</TableCell>
                        <TableCell>
                          <StatusBadge tone={incident.tone}>{incident.label}</StatusBadge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {job.started_at ? formatUtc(job.started_at) : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <p className="text-muted-foreground text-sm">No active failures are recorded for current jobs.</p>
            )}
          </CardContent>
        </Card>

        <Accordion type="single" collapsible className="rounded-lg border px-4">
          <AccordionItem value="runs">
            <AccordionTrigger className="text-sm">
              Full monitoring history · {runs.length} recorded runs
            </AccordionTrigger>
            <AccordionContent>
              {runs.length === 0 ? (
                <p className="text-muted-foreground text-sm">No pipeline attempts are stored.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Started UTC</TableHead>
                        <TableHead>Job</TableHead>
                        <TableHead>Reading</TableHead>
                        <TableHead>Duration</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {runs.map((run, index) => {
                        const incident = summary.incidents[index] ?? classifyIncident(run, runs, matchLatest(run, jobs));
                        const readingTone: StatusTone =
                          incident.tone === "ok"
                            ? "ok"
                            : incident.tone === "bad"
                              ? "bad"
                              : incident.tone === "warn"
                                ? "warn"
                                : "neutral";
                        return (
                          <TableRow key={run.id}>
                            <TableCell className="font-mono text-xs">{formatUtc(run.started_at)}</TableCell>
                            <TableCell>{formatJobName(run.job_name)}</TableCell>
                            <TableCell>
                              <StatusBadge tone={readingTone}>{incident.label}</StatusBadge>
                              <span className="text-muted-foreground ml-2 text-xs">stored {run.state}</span>
                            </TableCell>
                            <TableCell className="tabular-nums">{formatDuration(run.duration_ms)}</TableCell>
                            <TableCell>
                              <Button
                                type="button"
                                variant="link"
                                size="sm"
                                className="h-auto p-0"
                                onClick={() => setOpenId(openId === run.id ? null : run.id)}
                              >
                                {openId === run.id ? "Hide" : "Details"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
              {openId !== null ? (
                <p className="text-muted-foreground mt-4 text-sm">
                  {runs.find((run) => run.id === openId)?.detail ??
                    runs.find((run) => run.id === openId)?.error_detail ??
                    "No detail stored."}
                </p>
              ) : null}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </PageSection>
    </PageFrame>
  );
}

function activitySummary(run: Run) {
  const duration = formatDuration(run.duration_ms);
  return duration !== "—" ? `${run.state} · ${duration}` : run.state;
}

function formatActivityTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return (
    new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "UTC",
    }).format(date) + " UTC"
  );
}