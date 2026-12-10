"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { CopyId } from "@/components/copy-id";
import { PipelineFlow } from "@/components/showcase/pipeline-flow";
import { StatusBadge, statusToneFromState } from "@/components/status-badge";
import { TitanOverviewThroughputMetric, type ThroughputPoint } from "@/components/titan-overview-throughput";
import type { ArchNode } from "@/components/showcase/architecture-map";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDisposition, formatEventType, formatJobName, formatServiceName } from "@/lib/presentation/format";
import type { RecentEvent } from "@/lib/types";
import { formatCount, formatMoney, formatUtc } from "@/lib/utils";

type Run = { id: number | string; job_name: string; state: string; started_at: string };

type Props = {
  throughput: ThroughputPoint[];
  archNodes: ArchNode[];
  publicationId: string | null | undefined;
  recordedAt: string | null;
  revenue: Record<string, string> | undefined;
  warehouseReady: boolean;
  warehouseError: string | null;
  qualityStatus: string | null;
  quarantined: number;
  logicalOrders: number;
  runs: Run[];
  checks: Record<string, string>;
  events: RecentEvent[];
  sort: "ingested" | "disposition";
  onSort: (value: "ingested" | "disposition") => void;
  silverPublicationId: string | null | undefined;
};

const PAGE_SIZE = 8;

export function TitanOverviewPanels({
  throughput,
  archNodes,
  publicationId,
  recordedAt,
  revenue,
  warehouseReady,
  warehouseError,
  qualityStatus,
  quarantined,
  logicalOrders,
  runs,
  checks,
  events,
  sort,
  onSort,
  silverPublicationId,
}: Props) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(events.length / PAGE_SIZE));
  const pageSafe = Math.min(page, pageCount);
  const pageRows = useMemo(() => {
    const start = (pageSafe - 1) * PAGE_SIZE;
    return events.slice(start, start + PAGE_SIZE);
  }, [events, pageSafe]);

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 lg:px-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle>Commerce data pipeline</CardTitle>
            <CardDescription>Transport → durable store → lake publication → warehouse serving</CardDescription>
          </div>
          <StatusBadge tone={warehouseReady ? "ok" : "warn"}>{warehouseReady ? "Serving" : "Pending"}</StatusBadge>
        </CardHeader>
        <CardContent>
          <PipelineFlow nodes={archNodes} publicationId={publicationId} recordedAt={recordedAt} />
        </CardContent>
      </Card>

      <div className="grid items-start gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader className="gap-1 pb-2">
            <CardTitle className="text-base">Revenue by currency</CardTitle>
            <CardDescription>Published snapshot totals</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 pt-0">
            {revenue && Object.keys(revenue).length ? (
              Object.entries(revenue).map(([currency, amount]) => (
                <div className="flex items-center justify-between gap-3 border-b py-1.5 last:border-0" key={currency}>
                  <span className="text-sm font-medium">{currency}</span>
                  <span className="font-mono text-sm font-semibold tabular-nums">{formatMoney(amount, currency)}</span>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground text-sm">{warehouseError ?? "No published revenue is available."}</p>
            )}
          </CardContent>
        </Card>

        <TitanOverviewThroughputMetric points={throughput} />

        <Card>
          <CardHeader className="gap-1 pb-2">
            <CardTitle className="text-base">Pipeline &amp; quality</CardTitle>
            <CardDescription>Recent orchestration and gate outcome</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 pt-0">
            <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
              <div className="bg-muted/50 rounded-md px-1.5 py-2">
                <p className="text-muted-foreground">Quality</p>
                <p className="mt-0.5 text-sm font-semibold">{qualityStatus === "passed" ? "Passed" : (qualityStatus ?? "N/A")}</p>
              </div>
              <div className="bg-muted/50 rounded-md px-1.5 py-2">
                <p className="text-muted-foreground">Quarantined</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatCount(quarantined)}</p>
              </div>
              <div className="bg-muted/50 rounded-md px-1.5 py-2">
                <p className="text-muted-foreground">Orders</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatCount(logicalOrders)}</p>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              {runs.slice(0, 3).map((run) => (
                <div className="flex items-center justify-between gap-2 text-sm" key={run.id}>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{formatJobName(run.job_name)}</p>
                    <p className="text-muted-foreground text-[11px]">{formatUtc(run.started_at)}</p>
                  </div>
                  <StatusBadge tone={statusToneFromState(run.state)}>{formatDisposition(run.state)}</StatusBadge>
                </div>
              ))}
              {!runs.length ? <p className="text-muted-foreground text-sm">No pipeline activity recorded.</p> : null}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-1 pb-2">
          <CardTitle className="text-base">Platform health</CardTitle>
          <CardDescription>Readiness from the operational API</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 pt-0">
          {Object.entries(checks).map(([name, state]) => (
            <div className="bg-muted/40 flex items-center gap-2 rounded-md border px-2.5 py-1.5" key={name}>
              <span className="text-sm font-medium">{formatServiceName(name)}</span>
              <StatusBadge tone={statusToneFromState(state)}>
                {state === "ok" ? "Healthy" : formatDisposition(state)}
              </StatusBadge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Recent operational activity</CardTitle>
              <CardDescription>Persisted commerce events</CardDescription>
            </div>
            <Select
              value={sort}
              onValueChange={(value) => {
                setPage(1);
                onSort(value as "ingested" | "disposition");
              }}
            >
              <SelectTrigger className="w-[180px]" aria-label="Sort recent events">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ingested">Ingested time</SelectItem>
                  <SelectItem value="disposition">Disposition</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="px-0">
            {events.length ? (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ingested UTC</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Disposition</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.map((event) => (
                      <TableRow key={event.event_id}>
                        <TableCell className="font-mono text-xs">{formatUtc(event.ingested_at)}</TableCell>
                        <TableCell className="text-sm">{formatEventType(event.event_type)}</TableCell>
                        <TableCell>
                          <StatusBadge tone={statusToneFromState(event.disposition)}>
                            {formatDisposition(event.disposition)}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {event.currency && event.total_amount ? formatMoney(event.total_amount, event.currency) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
                  <p className="text-muted-foreground text-xs">
                    Page {pageSafe} of {pageCount} · {events.length} events
                  </p>
                  <Pagination className="mx-0 w-auto justify-end">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          onClick={(event) => {
                            event.preventDefault();
                            setPage((current) => Math.max(1, current - 1));
                          }}
                          aria-disabled={pageSafe <= 1}
                          className={pageSafe <= 1 ? "pointer-events-none" : undefined}
                        />
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          onClick={(event) => {
                            event.preventDefault();
                            setPage((current) => Math.min(pageCount, current + 1));
                          }}
                          aria-disabled={pageSafe >= pageCount}
                          className={pageSafe >= pageCount ? "pointer-events-none" : undefined}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground px-6 pb-4 text-sm">No events have been persisted yet.</p>
            )}
          </CardContent>
        </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Explore the platform</CardTitle>
          <CardDescription>Jump to recorded flows without leaving the showcase</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {[
            { href: "/streaming", label: "Play event stream", detail: "Recorded replay · 800 events" },
            { href: "/pipelines", label: "Trace publications", detail: "Spark → warehouse lineage" },
            { href: "/data-quality", label: "Quality gates", detail: "Blocking checks before serve" },
            { href: "/evidence", label: "Measured results", detail: "Repository benchmarks" },
          ].map((item) => (
            <Link
              className="hover:bg-accent/60 flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 transition-colors"
              href={item.href}
              key={item.href}
            >
              <span className="text-sm font-medium">{item.label}</span>
              <span className="text-muted-foreground text-xs">{item.detail}</span>
            </Link>
          ))}
        </CardContent>
      </Card>

      <Accordion type="single" collapsible className="rounded-lg border px-4">
        <AccordionItem value="technical" className="border-0">
          <AccordionTrigger className="text-sm">Technical details &amp; publication IDs</AccordionTrigger>
          <AccordionContent className="flex flex-col gap-3 text-sm">
            <p className="text-muted-foreground text-xs leading-relaxed">
              Persisted events and published warehouse snapshots are distinct layers. Logical orders{" "}
              {formatCount(logicalOrders)} in this snapshot.
            </p>
            <p className="flex flex-wrap items-center gap-2">
              Warehouse publication <CopyId value={publicationId ?? null} />
            </p>
            <p className="flex flex-wrap items-center gap-2">
              Silver publication <CopyId value={silverPublicationId ?? null} />
            </p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
