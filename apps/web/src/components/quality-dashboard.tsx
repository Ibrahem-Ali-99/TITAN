"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

import { PageFrame, PageSection } from "@/components/page-frame";
import { StatusBadge, severityToneFromLevel } from "@/components/status-badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { formatDatasetLabel, formatPublicationSummary, formatSeverityLabel } from "@/lib/presentation/format";
import { ApiError, getJson } from "@/lib/api";
import type { IngestionStats, WarehouseStatus } from "@/lib/types";
import { cn, formatCount, formatUtc } from "@/lib/utils";

type QualityRun = {
  run_id: string;
  status: string;
  warehouse_publication_id: string;
  silver_publication_id: string | null;
  failure_count: number;
  injected: string | null;
  finished_at: string | null;
};
type Finding = {
  id: number;
  run_id: string;
  check_id: string;
  check_type: string;
  severity: string;
  dataset: string;
  observed: string;
  expected: string;
  detail: string;
  passed: boolean;
  blocks_publication: boolean;
  business_id: string | null;
};

export function QualityDashboard() {
  const [runs, setRuns] = useState<QualityRun[] | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [warehouse, setWarehouse] = useState<WarehouseStatus | null>(null);
  const [ingestionStats, setIngestionStats] = useState<IngestionStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [expandedFindingId, setExpandedFindingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [history, allFindings, status, stats] = await Promise.all([
          getJson<{ runs: QualityRun[] }>("/api/v1/quality/runs?limit=40"),
          getJson<{ findings: Finding[] }>("/api/v1/quality/findings?failed_only=false&limit=200"),
          getJson<WarehouseStatus>("/api/v1/warehouse/status").catch(() => null),
          getJson<IngestionStats>("/api/v1/ingestion/stats").catch(() => null),
        ]);
        if (!cancelled) {
          setRuns(history.runs);
          setFindings(allFindings.findings);
          setWarehouse(status);
          setIngestionStats(stats);
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : "The API request failed.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const current = useMemo(() => {
    const publication = warehouse?.ready ? warehouse.warehouse_publication_id : null;
    return publication && runs ? (runs.find((run) => run.warehouse_publication_id === publication) ?? null) : null;
  }, [runs, warehouse]);

  const inspectedRun = current ?? runs?.[0] ?? null;

  const currentFindings = useMemo(
    () => (inspectedRun ? findings.filter((finding) => finding.run_id === inspectedRun.run_id) : []),
    [findings, inspectedRun],
  );

  const currentFailedFindings = currentFindings.filter((finding) => !finding.passed);
  const currentBlockingFindings = currentFailedFindings.filter((finding) => finding.blocks_publication);

  const inspectedFindings = useMemo(() => {
    const rows = inspectedRun ? findings.filter((finding) => finding.run_id === inspectedRun.run_id) : [];
    const scoped = rows.length ? rows : findings.slice(0, 80);
    const normalized = query.trim().toLowerCase();
    if (!normalized) return scoped;
    return scoped.filter((finding) =>
      [finding.check_id, finding.check_type, finding.dataset, finding.severity, finding.detail, finding.business_id, finding.observed, finding.expected].some(
        (value) => value?.toLowerCase().includes(normalized),
      ),
    );
  }, [findings, inspectedRun, query]);

  const historicalFailures = (runs ?? []).filter((run) => run.status !== "passed").length;
  const maxFailures = Math.max(1, ...(runs ?? []).map((run) => run.failure_count));

  if (loading) {
    return (
      <div className="@container/main flex flex-1 flex-col gap-4 py-4 md:gap-6 md:py-6">
        <div className="grid gap-4 px-4 lg:px-6 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton className="h-28 rounded-xl" key={index} />
          ))}
        </div>
        <Skeleton className="mx-4 h-96 rounded-xl lg:mx-6" />
      </div>
    );
  }

  if (!runs) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <Alert variant="destructive">
          <AlertTitle>Quality unavailable</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const currentPassed = current?.status === "passed";

  return (
    <PageFrame
      title="Data quality"
      description="Blocking gates, reconciled evidence, and explainable failures"
      aside={
        currentPassed ? (
          <StatusBadge tone="ok">Current passed</StatusBadge>
        ) : current ? (
          <StatusBadge tone="bad">Current failed</StatusBadge>
        ) : (
          <StatusBadge tone="warn">No evidence</StatusBadge>
        )
      }
    >
      {error ? (
        <PageSection>
          <Alert>
            <AlertTitle>Refresh delayed</AlertTitle>
            <AlertDescription>The latest refresh failed. Figures below are the previous response. {error}</AlertDescription>
          </Alert>
        </PageSection>
      ) : null}

      <PageSection>
        <div className="grid grid-cols-2 gap-2 md:gap-4 xl:grid-cols-4">
          <Card
            className={cn(
              "gap-0 py-0",
              currentPassed ? "border-emerald-500/30" : current ? "border-red-500/30" : undefined,
            )}
          >
            <CardHeader className="gap-1 px-3 py-3 md:px-4 md:py-4">
              <CardDescription>Current gate</CardDescription>
              <CardTitle className="text-xl font-semibold md:text-2xl">
                {currentPassed ? "Pass" : current ? "Fail" : "—"}
              </CardTitle>
              <CardAction>
                <StatusBadge tone={currentPassed ? "ok" : current ? "bad" : "warn"}>
                  {current?.status ?? "unknown"}
                </StatusBadge>
              </CardAction>
            </CardHeader>
            <CardFooter className="text-muted-foreground px-3 pt-0 pb-3 text-[11px] md:px-4 md:pb-4 md:text-xs">
              {current?.finished_at ? formatUtc(current.finished_at) : "No validation timestamp"}
            </CardFooter>
          </Card>
          <SummaryMetric label="Failed checks" value={formatCount(current?.failure_count ?? null)} />
          <SummaryMetric label="Findings" value={formatCount(currentFailedFindings.length)} />
          <SummaryMetric
            label="Blocking"
            value={formatCount(currentBlockingFindings.length)}
            footnote={
              ingestionStats !== null ? `${formatCount(ingestionStats.quarantined_records)} quarantined records` : undefined
            }
          />
        </div>
        {warehouse?.warehouse_publication_id ? (
          <p className="text-muted-foreground mt-3 text-xs">
            {formatPublicationSummary(warehouse.warehouse_publication_id, {
              recordedAt: warehouse.published_at,
              kind: "warehouse",
            })}
          </p>
        ) : null}
      </PageSection>

      <PageSection>
        <Card>
          <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>Validation checks</CardTitle>
              <CardDescription>
                {inspectedRun
                  ? `Current gate run · ${formatUtc(inspectedRun.finished_at) ?? "in progress"}`
                  : "Latest available run"}
              </CardDescription>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-72">
              <label className="sr-only" htmlFor="quality-search">
                Search checks
              </label>
              <Input
                id="quality-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Rule, dataset, ID, or evidence"
              />
              <StatusBadge tone="info" className="w-fit">
                {inspectedFindings.length} rows
              </StatusBadge>
            </div>
          </CardHeader>
          <div className="px-6 pb-6">
            {inspectedFindings.length ? (
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[14rem]">Check</TableHead>
                      <TableHead className="min-w-[10rem]">Dataset</TableHead>
                      <TableHead className="w-[9.5rem]">Result</TableHead>
                      <TableHead className="w-[8rem]">Severity</TableHead>
                      <TableHead className="min-w-[12rem]">Evidence</TableHead>
                      <TableHead className="w-[6.5rem]">Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inspectedFindings.map((finding) => {
                      const expanded = expandedFindingId === finding.id;
                      return (
                        <Fragment key={finding.id}>
                          <TableRow
                            className="align-top"
                            data-state={expanded ? "selected" : undefined}
                          >
                            <TableCell className="py-3 whitespace-normal">
                              <p className="leading-snug font-medium">
                                {humanizeRule(finding.check_id)}
                              </p>
                              <p className="text-muted-foreground mt-0.5 text-xs leading-snug">
                                {humanizeType(finding.check_type)}
                              </p>
                            </TableCell>
                            <TableCell className="py-3 text-sm leading-snug whitespace-normal">
                              {formatDatasetLabel(finding.dataset)}
                            </TableCell>
                            <TableCell className="py-3 whitespace-normal">
                              <div className="flex flex-col items-start gap-1.5">
                                <StatusBadge
                                  tone={finding.passed ? "ok" : "bad"}
                                  className="h-5 px-2 text-[11px] leading-none"
                                >
                                  {finding.passed ? "Passed" : "Failed"}
                                </StatusBadge>
                                {finding.passed && finding.blocks_publication ? (
                                  <StatusBadge
                                    tone="neutral"
                                    className="h-5 px-2 text-[11px] leading-none font-normal"
                                  >
                                    Blocking if failed
                                  </StatusBadge>
                                ) : null}
                                {!finding.passed && finding.blocks_publication ? (
                                  <StatusBadge
                                    tone="bad"
                                    className="h-5 px-2 text-[11px] leading-none"
                                  >
                                    Blocks publication
                                  </StatusBadge>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell className="py-3 whitespace-normal">
                              <StatusBadge
                                tone={severityToneFromLevel(finding.severity)}
                                className="h-5 px-2 text-[11px] leading-none"
                              >
                                {formatSeverityLabel(finding.severity)}
                              </StatusBadge>
                            </TableCell>
                            <TableCell className="text-muted-foreground py-3 text-xs leading-snug whitespace-normal">
                              {summarizeFinding(finding)}
                            </TableCell>
                            <TableCell className="py-3 whitespace-normal">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 px-2 text-xs"
                                aria-expanded={expanded}
                                aria-controls={`quality-evidence-${finding.id}`}
                                onClick={() =>
                                  setExpandedFindingId(expanded ? null : finding.id)
                                }
                              >
                                Evidence
                                <ChevronDown
                                  className={cn(
                                    "size-3.5 transition-transform",
                                    expanded ? "rotate-180" : undefined,
                                  )}
                                  aria-hidden
                                />
                              </Button>
                            </TableCell>
                          </TableRow>
                          {expanded ? (
                            <TableRow className="bg-muted/30 hover:bg-muted/30">
                              <TableCell
                                colSpan={6}
                                id={`quality-evidence-${finding.id}`}
                                className="px-4 py-4 whitespace-normal"
                              >
                                <div className="text-muted-foreground grid gap-3 text-xs sm:grid-cols-2">
                                  <p className="text-foreground/90 sm:col-span-2">
                                    {finding.detail || "No explanation recorded."}
                                  </p>
                                  <p className="min-w-0 break-words">
                                    Rule ID:{" "}
                                    <code className="font-mono break-all">{finding.check_id}</code>
                                  </p>
                                  <p className="min-w-0 break-words">
                                    Dataset:{" "}
                                    <code className="font-mono break-all">{finding.dataset}</code>
                                  </p>
                                  <p className="min-w-0 break-words sm:col-span-2">
                                    Business ID:{" "}
                                    <code className="font-mono break-all">
                                      {finding.business_id ?? "—"}
                                    </code>
                                  </p>
                                  <div className="min-w-0">
                                    <p className="text-foreground/80 mb-1 font-medium">Observed</p>
                                    <EvidenceBlock value={finding.observed} />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-foreground/80 mb-1 font-medium">Expected</p>
                                    <EvidenceBlock value={finding.expected} />
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="text-muted-foreground py-8 text-center text-sm">
                {query
                  ? "No quality evidence matches this search."
                  : "No structured quality findings are available for the current run."}
              </p>
            )}
          </div>
        </Card>
      </PageSection>

      <PageSection>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Execution history</CardTitle>
              <CardDescription>Recorded quality runs and publication state</CardDescription>
            </CardHeader>
            <div className="px-6 pb-6">
              {runs.length ? (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Finished UTC</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Failures</TableHead>
                        <TableHead>Injection</TableHead>
                        <TableHead>Publication</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {runs.map((run) => {
                        const serving = warehouse?.warehouse_publication_id === run.warehouse_publication_id;
                        const barWidth = run.failure_count
                          ? Math.max(8, (run.failure_count / maxFailures) * 100)
                          : 4;
                        return (
                          <TableRow key={run.run_id}>
                            <TableCell className="font-mono text-xs whitespace-nowrap">
                              {formatUtc(run.finished_at)}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge tone={run.status === "passed" ? "ok" : "bad"}>{run.status}</StatusBadge>
                                {serving ? (
                                  <span className="text-primary text-xs font-medium">serving</span>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex min-w-[5rem] items-center gap-2">
                                <span className="tabular-nums">{run.failure_count}</span>
                                <div className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
                                  <div
                                    className="bg-destructive/80 h-full rounded-full"
                                    style={{ width: `${barWidth}%` }}
                                    aria-hidden
                                  />
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">{run.injected ?? "—"}</TableCell>
                            <TableCell className="font-mono text-xs" title={run.warehouse_publication_id}>
                              {run.warehouse_publication_id.slice(0, 10)}…
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-muted-foreground py-6 text-center text-sm">No quality run has been recorded.</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Publication integrity</CardTitle>
              <CardDescription>Current publication and source identifiers</CardDescription>
            </CardHeader>
            <div className="px-6 pb-6">
              <Accordion type="single" collapsible defaultValue="integrity">
                <AccordionItem value="integrity">
                  <AccordionTrigger>Identifiers and blocking state</AccordionTrigger>
                  <AccordionContent>
                    <dl className="space-y-3 text-sm">
                      <div>
                        <dt className="text-muted-foreground text-xs">Current candidate</dt>
                        <dd className="font-medium">
                          {currentPassed ? "Validated" : current ? "Failed" : "No evidence"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground text-xs">Warehouse publication</dt>
                        <dd>
                          <CopyId
                            value={current?.warehouse_publication_id ?? warehouse?.warehouse_publication_id ?? null}
                          />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground text-xs">Silver publication</dt>
                        <dd>
                          <CopyId value={current?.silver_publication_id ?? warehouse?.silver_publication_id ?? null} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground text-xs">Active blocking state</dt>
                        <dd className="font-medium">
                          {currentPassed ? "No" : currentBlockingFindings.length ? "Review" : "Not measured"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground text-xs">Prior failed runs</dt>
                        <dd className="font-medium tabular-nums">{formatCount(historicalFailures)}</dd>
                      </div>
                    </dl>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </Card>
        </div>
        <p className="text-muted-foreground mt-4 text-xs">
          Historical failures are context, not active incidents. Blocking state follows current API evidence.
        </p>
      </PageSection>
    </PageFrame>
  );
}

function SummaryMetric({
  label,
  value,
  footnote,
}: {
  label: string;
  value: string;
  footnote?: string;
}) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="gap-1 px-3 py-3 md:px-4 md:py-4">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-xl font-semibold tabular-nums md:text-2xl">{value}</CardTitle>
      </CardHeader>
      {footnote ? (
        <CardFooter className="text-muted-foreground px-3 pt-0 pb-3 text-[11px] md:px-4 md:pb-4 md:text-xs">
          {footnote}
        </CardFooter>
      ) : null}
    </Card>
  );
}

function humanizeRule(value: string) {
  const known: Record<string, string> = {
    "orders.revenue_matches_lines": "Order revenue matches line items",
    "orders.order_items_exist": "Every accepted order has order lines",
    "orders.silver_clickhouse_revenue": "Silver and ClickHouse revenue agree",
    "orders.currency": "Order currency is supported",
    "orders.unique_order_id": "Order IDs are unique",
    "payments.matched_order_exists": "Payments reference an accepted order",
    "items.positive_quantity": "Order item quantities are positive",
    "freshness.event_age_days": "Event age within freshness window",
    "freshness.warehouse_publication_age_seconds": "Warehouse publication freshness",
    "reconciliation.postgres_accepted_orders": "PostgreSQL accepted-order reconciliation",
  };
  return (
    known[value] ??
    value
      .replaceAll(".", " · ")
      .replaceAll("_", " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

function humanizeType(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function EvidenceBlock({ value }: { value: string }) {
  const currency = parseCurrencyEvidence(value);
  if (currency) {
    return (
      <ul className="font-mono space-y-0.5">
        {CURRENCY_ORDER.map((code) => (
          <li key={code}>
            {code} {formatCurrencyAmount(currency[code])}
          </li>
        ))}
      </ul>
    );
  }
  return <code className="font-mono break-all">{formatEvidence(value)}</code>;
}

function formatEvidence(value: string) {
  const currency = parseCurrencyEvidence(value);
  if (currency) return formatCurrencyEvidenceLines(currency).join("\n");
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.entries(parsed as Record<string, unknown>)
        .map(([key, item]) => `${key}: ${String(item)}`)
        .join("\n");
    }
  } catch {
    /* plain scalar evidence */
  }
  return value;
}

function summarizeFinding(finding: Finding) {
  const currency = parseCurrencyEvidence(finding.observed);
  if (currency) {
    const expected = parseCurrencyEvidence(finding.expected);
    const matched =
      expected &&
      CURRENCY_ORDER.every((code) => expected[code] === currency[code]);
    return (
      <div className="space-y-1">
        <p className="text-foreground/80 font-medium">
          {matched ? "Matched by currency" : "Variance by currency"}
        </p>
        <ul className="font-mono space-y-0.5">
          {CURRENCY_ORDER.map((code) => (
            <li key={code}>
              {code} {formatCurrencyAmount(currency[code])}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const observed = Number(finding.observed);
  if (Number.isFinite(observed)) {
    if (finding.check_id === "freshness.event_age_days") {
      return `${observed} day${observed === 1 ? "" : "s"} old`;
    }
    if (finding.check_id === "freshness.warehouse_publication_age_seconds") {
      return `${formatDurationSeconds(observed)} since publish`;
    }
    if (observed === 0 && finding.passed) return "Matched · no variance";
    return `${finding.passed ? "Matched" : "Observed"} · ${finding.observed}`;
  }
  return formatEvidence(finding.observed).slice(0, 90);
}

const CURRENCY_ORDER = ["EUR", "GBP", "USD"] as const;

function parseCurrencyEvidence(value: string): Record<string, string> | null {
  const match = value.match(
    /^\{['"]EUR['"]:\s*['"]([^'"]+)['"],\s*['"]GBP['"]:\s*['"]([^'"]+)['"],\s*['"]USD['"]:\s*['"]([^'"]+)['"]\}$/,
  );
  return match ? { EUR: match[1], GBP: match[2], USD: match[3] } : null;
}

function formatCurrencyAmount(value: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatCurrencyEvidenceLines(value: Record<string, string>) {
  return CURRENCY_ORDER.map((code) => `${code} ${formatCurrencyAmount(value[code])}`);
}

function formatDurationSeconds(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.round(seconds % 60);
  if (minutes < 60) return `${minutes}m ${remainder}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}