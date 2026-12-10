"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";

import { PageFrame, PageSection } from "@/components/page-frame";
import { EventInspector } from "@/components/showcase/event-inspector";
import { PlaybackToolbar } from "@/components/streaming/playback-toolbar";
import { StatusBadge, statusToneFromState, type StatusTone } from "@/components/status-badge";
import { ActivityChart } from "@/components/ui/charts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ApiError, getJson } from "@/lib/api";
import { SHOWCASE_MODE, refreshIntervalMs } from "@/lib/showcase";
import { loadReplayEvents, toRecentEvent, type ReplayEvent } from "@/lib/showcase-streaming";
import {
  formatDisposition,
  formatEventType,
  formatShortId,
  formatStreamTopic,
} from "@/lib/presentation/format";
import { distributionBarWidth } from "@/lib/streaming";
import type { IngestionStats, QuarantineList, RecentEvent, RecentEventsResponse, ReplayList } from "@/lib/types";
import { formatCount, formatMoney, formatUtc } from "@/lib/utils";

function dispositionTone(disposition: string): StatusTone {
  if (disposition === "accepted" || disposition === "persisted") return "ok";
  if (disposition.includes("quarantine")) return "warn";
  return statusToneFromState(disposition);
}

export function StreamingDashboard() {
  const [stats, setStats] = useState<IngestionStats | null>(null);
  const [events, setEvents] = useState<RecentEventsResponse | null>(null);
  const [quarantine, setQuarantine] = useState<QuarantineList | null>(null);
  const [replays, setReplays] = useState<ReplayList | null>(null);
  const [lag, setLag] = useState<{ available: boolean; total_lag: number | null; detail: string } | null>(null);
  const [query, setQuery] = useState("");
  const [eventType, setEventType] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedEvent, setSelectedEvent] = useState<RecentEvent | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [replayRows, setReplayRows] = useState<ReplayEvent[]>([]);
  const [replayIndex, setReplayIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [nextStats, nextEvents, nextQuarantine, nextReplays, nextMonitoring] = await Promise.all([
          getJson<IngestionStats>("/api/v1/ingestion/stats"),
          getJson<RecentEventsResponse>("/api/v1/events/recent?limit=100"),
          getJson<QuarantineList>("/api/v1/ingestion/quarantine?limit=50"),
          getJson<ReplayList>("/api/v1/ingestion/replays?limit=20"),
          getJson<{ ingestion_lag: { available: boolean; total_lag: number | null; detail: string } }>(
            "/api/v1/monitoring/overview",
          ).catch(() => null),
        ]);
        if (cancelled) return;
        setStats(nextStats);
        setEvents(nextEvents);
        setQuarantine(nextQuarantine);
        setReplays(nextReplays);
        setLag(nextMonitoring?.ingestion_lag ?? null);
        setError(null);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : "The API request failed.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    if (SHOWCASE_MODE) {
      void loadReplayEvents()
        .then((rows) => {
          if (!cancelled) {
            setReplayRows(rows);
            setReplayIndex(0);
          }
        })
        .catch((caught) => {
          if (!cancelled) setError(caught instanceof Error ? caught.message : "Replay bundle failed.");
        });
    }
    const interval = refreshIntervalMs(5000);
    const timer = interval ? window.setInterval(() => void load(), interval) : null;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!SHOWCASE_MODE || !playing || replayRows.length === 0) return;
    const tickMs = Math.max(50, Math.round(250 / speed));
    const timer = window.setInterval(() => {
      setReplayIndex((value) => {
        if (value >= replayRows.length - 1) {
          setPlaying(false);
          return value;
        }
        return value + 1;
      });
    }, tickMs);
    return () => window.clearInterval(timer);
  }, [playing, replayRows.length, speed]);

  const streamedItems = useMemo(() => {
    if (!SHOWCASE_MODE || replayRows.length === 0) return events?.items ?? [];
    return replayRows.slice(0, replayIndex + 1).map(toRecentEvent).reverse();
  }, [events?.items, replayIndex, replayRows]);

  const eventTypes = useMemo(
    () => ["all", ...new Set(streamedItems.map((item) => item.event_type))],
    [streamedItems],
  );
  const visibleEvents = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return streamedItems.filter((item) => {
      const matchesType = eventType === "all" || item.event_type === eventType;
      const haystack = `${item.event_id} ${item.order_id ?? ""} ${item.event_type} ${item.source}`.toLowerCase();
      return matchesType && (!needle || haystack.includes(needle));
    });
  }, [eventType, query, streamedItems]);
  const distribution = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of streamedItems) counts.set(item.event_type, (counts.get(item.event_type) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [streamedItems]);
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(visibleEvents.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pagedEvents = visibleEvents.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const inspectedEnvelope = useMemo(() => {
    if (!selectedEvent) return null;
    const row = replayRows.find((candidate) => candidate.event_id === selectedEvent.event_id);
    return (row?.envelope ?? null) as Record<string, unknown> | null;
  }, [replayRows, selectedEvent]);

  if (loading) {
    return (
      <PageFrame title="Streaming" description="Loading live stream outcomes…">
        <PageSection className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton className="h-28 rounded-xl" key={index} />
          ))}
        </PageSection>
        <PageSection>
          <Skeleton className="h-96 rounded-xl" />
        </PageSection>
      </PageFrame>
    );
  }

  if (!stats || !events || !quarantine || !replays) {
    return (
      <PageFrame title="Streaming">
        <PageSection>
          <Alert variant="destructive">
            <AlertTitle>Streaming unavailable</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </PageSection>
      </PageFrame>
    );
  }

  const lastActivity = stats.recent_activity.at(-1);
  const inbox = quarantine.items.slice(0, 6);
  const chartPoints = stats.recent_activity.map((point) => ({
    label: formatUtc(point.minute).slice(11, 16),
    persisted: point.persisted_events,
  }));

  function openInspector(item: RecentEvent) {
    setSelectedEvent(item);
    setInspectorOpen(true);
  }

  return (
    <PageFrame
      title="Streaming"
      description={
        SHOWCASE_MODE
          ? "Replay the recorded JSONL bundle, filter the stream, and inspect payloads without contacting Kafka."
          : "Observed ingestion, delivery, and quarantine evidence"
      }
      aside={
        <StatusBadge tone={SHOWCASE_MODE ? "info" : "neutral"}>
          {SHOWCASE_MODE ? "Recorded replay" : "At least once"}
        </StatusBadge>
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
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          <Card className="@container/card gap-2 py-3">
            <CardHeader className="gap-1 px-3 py-0">
              <CardDescription>Persisted events</CardDescription>
              <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">{formatCount(stats.persisted_events)}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground hidden px-3 pt-0 text-xs sm:block">API durable evidence</CardContent>
          </Card>
          <Card className="@container/card gap-2 py-3">
            <CardHeader className="gap-1 px-3 py-0">
              <CardDescription>Quarantined</CardDescription>
              <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">{formatCount(stats.quarantined_records)}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground hidden px-3 pt-0 text-xs sm:block">Retained rejects</CardContent>
          </Card>
          <Card className="@container/card gap-2 py-3">
            <CardHeader className="gap-1 px-3 py-0">
              <CardDescription>Consumer lag</CardDescription>
              <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">
                {lag?.available ? formatCount(lag.total_lag) : "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground hidden px-3 pt-0 text-xs sm:block">
              {lag?.available ? lag.detail : "Not exposed by monitoring API"}
            </CardContent>
          </Card>
          <Card className="@container/card gap-2 py-3">
            <CardHeader className="gap-1 px-3 py-0">
              <CardDescription>Observed / min</CardDescription>
              <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">
                {lastActivity ? formatCount(lastActivity.persisted_events) : "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground hidden px-3 pt-0 text-xs sm:block">Latest stats bucket</CardContent>
          </Card>
        </div>
      </PageSection>

      {SHOWCASE_MODE ? (
        <PageSection>
          <PlaybackToolbar
            playing={playing}
            speed={speed}
            index={replayIndex}
            total={replayRows.length}
            onPlayToggle={() => setPlaying((value) => !value)}
            onReset={() => {
              setPlaying(false);
              setReplayIndex(0);
            }}
            onSpeedChange={setSpeed}
            onScrub={(next) => {
              setPlaying(false);
              setReplayIndex(next);
            }}
          />
        </PageSection>
      ) : null}

      <PageSection>
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Event stream</CardTitle>
              <CardDescription>
                {visibleEvents.length} visible
                {SHOWCASE_MODE ? ` · ${streamedItems.length} revealed by replay` : ""}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" aria-hidden />
                <Input
                  className="pl-8"
                  aria-label="Search recent events"
                  placeholder="Search event, order, or source"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <Select
                value={eventType}
                onValueChange={(value) => {
                  setEventType(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[180px]" aria-label="Filter by event type">
                  <SelectValue placeholder="Event type" />
                </SelectTrigger>
                <SelectContent>
                  {eventTypes.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item === "all" ? "All types" : formatEventType(item)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {visibleEvents.length ? (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ingested (UTC)</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Order</TableHead>
                      <TableHead>Disposition</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedEvents.map((item) => (
                      <TableRow
                        key={item.event_id}
                        className="cursor-pointer"
                        data-state={selectedEvent?.event_id === item.event_id ? "selected" : undefined}
                        onClick={() => openInspector(item)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") openInspector(item);
                        }}
                        tabIndex={0}
                      >
                        <TableCell className="font-mono text-xs">{formatUtc(item.ingested_at)}</TableCell>
                        <TableCell>{formatEventType(item.event_type)}</TableCell>
                        <TableCell>
                          <MonoId value={item.order_id} label="Order id" />
                        </TableCell>
                        <TableCell>
                          <StatusBadge tone={dispositionTone(item.disposition)}>
                            {formatDisposition(item.disposition)}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {item.currency && item.total_amount ? formatMoney(item.total_amount, item.currency) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                  <p className="text-muted-foreground text-xs">
                    Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, visibleEvents.length)} of{" "}
                    {visibleEvents.length}
                  </p>
                  <Pagination className="mx-0 w-auto justify-end">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          className={currentPage === 1 ? "pointer-events-none" : undefined}
                          onClick={(event) => {
                            event.preventDefault();
                            if (currentPage > 1) setPage(currentPage - 1);
                          }}
                        />
                      </PaginationItem>
                      <PaginationItem>
                        <span className="px-2 text-sm tabular-nums" aria-live="polite">
                          {currentPage} / {pageCount}
                        </span>
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          className={currentPage === pageCount ? "pointer-events-none" : undefined}
                          onClick={(event) => {
                            event.preventDefault();
                            if (currentPage < pageCount) setPage(currentPage + 1);
                          }}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">No persisted events match this filter.</p>
            )}
          </CardContent>
        </Card>
      </PageSection>

      <Sheet
        open={inspectorOpen}
        onOpenChange={(open) => {
          setInspectorOpen(open);
          if (!open) setSelectedEvent(null);
        }}
      >
        <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Payload inspector</SheetTitle>
            <SheetDescription>Stored fields for the selected commerce event</SheetDescription>
          </SheetHeader>
          <EventInspector event={selectedEvent} envelope={inspectedEnvelope} onClose={() => setInspectorOpen(false)} />
        </SheetContent>
      </Sheet>

      <PageSection>
        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Minute throughput</CardTitle>
              <CardDescription>Recorded persisted events per minute</CardDescription>
            </CardHeader>
            <CardContent>
              <ActivityChart points={chartPoints} compact />
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Event mix</CardTitle>
              <CardDescription>
                {SHOWCASE_MODE ? "Distribution of revealed replay frames" : "Distribution in the current stream window"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {distribution.length ? (
                distribution.map(([name, count]) => (
                  <div className="grid grid-cols-[1fr_minmax(0,8rem)_2.5rem] items-center gap-2 text-sm" key={name}>
                    <span className="truncate">{formatEventType(name)}</span>
                    <div className="bg-muted h-2 overflow-hidden rounded-full">
                      <div
                        className="bg-chart-1 h-full rounded-full"
                        style={{ width: `${distributionBarWidth(count, distribution[0][1])}%` }}
                      />
                    </div>
                    <span className="text-muted-foreground text-right text-xs tabular-nums">{count}</span>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground text-sm">No events in the current stream window.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </PageSection>

      <PageSection>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-2">
              <div>
                <CardTitle className="text-base">Quarantine queue</CardTitle>
                <CardDescription>Rejected payloads remain traceable</CardDescription>
              </div>
              <StatusBadge tone={stats.quarantined_records ? "warn" : "ok"}>
                {formatCount(stats.quarantined_records)} records
              </StatusBadge>
            </CardHeader>
            <CardContent>
              {inbox.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Received</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Stream</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inbox.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs">{formatUtc(item.received_at)}</TableCell>
                        <TableCell>{formatDisposition(item.reason_code)}</TableCell>
                        <TableCell>{formatStreamTopic(item.kafka_topic)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-muted-foreground text-sm">No quarantined records returned.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Delivery contract</CardTitle>
              <CardDescription>Semantics exposed by the ingestion API</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm">
                <div className="flex justify-between gap-4 border-b pb-2">
                  <dt className="text-muted-foreground">Offset commit</dt>
                  <dd>After durable storage</dd>
                </div>
                <div className="flex justify-between gap-4 border-b pb-2">
                  <dt className="text-muted-foreground">Duplicate event id</dt>
                  <dd>Idempotent</dd>
                </div>
                <div className="flex justify-between gap-4 border-b pb-2">
                  <dt className="text-muted-foreground">Conflicting business key</dt>
                  <dd>Excluded from revenue</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Replay</dt>
                  <dd>Audited and protected</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </div>
      </PageSection>

      <PageSection>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Replay audit history</CardTitle>
            <CardDescription>Protected replay attempts recorded by the API</CardDescription>
          </CardHeader>
          <CardContent>
            {replays.items.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Requested (UTC)</TableHead>
                    <TableHead>Outcome</TableHead>
                    <TableHead>Mode</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {replays.items.slice(0, 8).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">{formatUtc(item.requested_at)}</TableCell>
                      <TableCell>
                        <StatusBadge tone={statusToneFromState(item.outcome)}>{formatDisposition(item.outcome)}</StatusBadge>
                      </TableCell>
                      <TableCell>{formatDisposition(item.mode)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-muted-foreground text-sm">No replay attempts recorded.</p>
            )}
          </CardContent>
        </Card>
      </PageSection>

      <PageSection>
        <p className="text-muted-foreground text-xs">
          Consumed outcomes {formatCount(stats.kafka_consumed_events)}. Replay requires authorization.{" "}
          {lag?.available ? `Consumer lag ${formatCount(lag.total_lag)} records.` : "Consumer lag not exposed by API."}
        </p>
      </PageSection>
    </PageFrame>
  );
}

function MonoId({ value, label }: { value: string | null | undefined; label: string }) {
  if (!value) return <>—</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="font-mono text-xs underline-offset-2 hover:underline" aria-label={`${label}: ${value}`}>
          {formatShortId(value, 12)}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-sm font-mono text-xs">
        {value}
      </TooltipContent>
    </Tooltip>
  );
}