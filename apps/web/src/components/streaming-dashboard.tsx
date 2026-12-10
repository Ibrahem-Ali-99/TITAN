"use client";

import { useEffect, useMemo, useState } from "react";

import "@/components/pages/streaming/streaming-page.css";

import { ActivityChart } from "@/components/ui/charts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DataTable,
  Empty,
  ErrorState,
  LoadingState,
  MetaList,
  Notice,
  PageHeader,
  ScopeBar,
  StatusBadge,
  StatusPill,
  Td,
  TechnicalDetails,
  Th,
} from "@/components/ui/ops";
import { EventInspector } from "@/components/showcase/event-inspector";
import { PlaybackToolbar } from "@/components/streaming/playback-toolbar";
import { ApiError, getJson } from "@/lib/api";
import { SHOWCASE_MODE, refreshIntervalMs } from "@/lib/showcase";
import { loadReplayEvents, toRecentEvent, type ReplayEvent } from "@/lib/showcase-streaming";
import {
  formatDisposition,
  formatEventType,
  formatShortId,
  formatStreamTopic,
} from "@/lib/presentation/format";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { distributionBarWidth } from "@/lib/streaming";
import type { IngestionStats, QuarantineList, RecentEvent, RecentEventsResponse, ReplayList } from "@/lib/types";
import { formatCount, formatMoney, formatUtc } from "@/lib/utils";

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
  const [selectedEnvelope, setSelectedEnvelope] = useState<Record<string, unknown> | null>(null);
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
          getJson<{ ingestion_lag: { available: boolean; total_lag: number | null; detail: string } }>("/api/v1/monitoring/overview").catch(() => null),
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

  const eventTypes = useMemo(() => ["all", ...new Set(streamedItems.map((item) => item.event_type))], [streamedItems]);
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

  const leadEventId = pagedEvents[0]?.event_id ?? null;
  useEffect(() => {
    if (!leadEventId) return;
    if (selectedEvent && pagedEvents.some((item) => item.event_id === selectedEvent.event_id)) return;
    const item = pagedEvents[0];
    if (!item) return;
    setSelectedEvent(item);
    const row = replayRows.find((candidate) => candidate.event_id === item.event_id);
    setSelectedEnvelope(row?.envelope ?? null);
  }, [leadEventId, currentPage, selectedEvent, replayRows, pagedEvents]);

  if (loading) return <LoadingState label="Loading live stream outcomes…" />;
  if (!stats || !events || !quarantine || !replays) return <ErrorState title="Streaming unavailable" detail={error} />;

  const lastActivity = stats.recent_activity.at(-1);
  const inbox = quarantine.items.slice(0, 4);
  const chartPoints = stats.recent_activity.map((point) => ({
    label: formatUtc(point.minute).slice(11, 16),
    persisted: point.persisted_events,
  }));

  return (
    <div className="streaming-page">
      <PageHeader
        breadcrumb="Streaming"
        title="Event streaming"
        description={
          SHOWCASE_MODE
            ? "Replay the recorded JSONL bundle, filter the stream, and inspect payloads without contacting Kafka."
            : "Observed ingestion, delivery and quarantine evidence"
        }
        aside={<StatusPill tone="info">{SHOWCASE_MODE ? "Recorded replay" : "At least once"}</StatusPill>}
      />
      {error ? <Notice>The latest refresh failed. Figures below are the previous response. {error}</Notice> : null}

      <section className="streaming-page__shell" aria-label="Stream explorer">
        <div className="streaming-page__head">
          <div>
            <h2>Stream explorer</h2>
            <p>
              {SHOWCASE_MODE
                ? "Deterministic playback of event-replay.jsonl with searchable event inspection"
                : "Filter and inspect persisted commerce events"}
            </p>
          </div>
          <StatusPill tone="info">
            {visibleEvents.length} visible · {streamedItems.length} revealed
          </StatusPill>
        </div>

        {SHOWCASE_MODE ? (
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
        ) : null}

        <div className="streaming-page__metrics" aria-label="Streaming metrics">
          <div>
            <span>Observed / min</span>
            <b>{lastActivity ? formatCount(lastActivity.persisted_events) : "—"}</b>
            <small>Latest bucket</small>
          </div>
          <div>
            <span>Persisted total</span>
            <b>{formatCount(stats.persisted_events)}</b>
            <small>Durable events</small>
          </div>
          <div>
            <span>Quarantined</span>
            <b>{formatCount(stats.quarantined_records)}</b>
            <small>Traceable rejects</small>
          </div>
          <div>
            <span>Consumer lag</span>
            <b>{lag?.available ? formatCount(lag.total_lag) : "—"}</b>
            <small>{lag?.available ? "Measured records" : "Not exposed"}</small>
          </div>
        </div>

        <div className="streaming-page__insights">
          <div className="streaming-page__insight">
            <h3>Minute throughput</h3>
            <ActivityChart points={chartPoints} />
          </div>
          <div className="streaming-page__insight">
            <h3>Event mix (revealed stream)</h3>
            <div className="streaming-page__distribution" aria-label="Event type distribution">
              {distribution.length ? (
                distribution.map(([name, count]) => (
                  <div className="streaming-page__distribution-row" key={name}>
                    <span>{formatEventType(name)}</span>
                    <i aria-hidden>
                      <b style={{ width: distributionBarWidth(count, distribution[0][1]) }} />
                    </i>
                    <strong>{count}</strong>
                  </div>
                ))
              ) : (
                <Empty>No events in the current stream window.</Empty>
              )}
            </div>
          </div>
        </div>

        <div className="streaming-page__workspace">
          <div className="streaming-page__stream-main">
            <div className="streaming-page__tools">
              <Input
                className="streaming-page__search"
                aria-label="Search recent events"
                placeholder="Search event, order or source"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
              <div className="streaming-page__chips" role="group" aria-label="Filter by event type">
                {eventTypes.slice(0, 8).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={eventType === item}
                    onClick={() => {
                      setEventType(item);
                      setPage(1);
                    }}
                  >
                    {item === "all" ? "All types" : formatEventType(item)}
                  </button>
                ))}
              </div>
            </div>
            {visibleEvents.length ? (
              <>
                <DataTable className="stream-table" label="Recent event stream">
                  <thead>
                    <tr>
                      <Th>Ingested UTC</Th>
                      <Th>Type</Th>
                      <Th>Order</Th>
                      <Th>Disposition</Th>
                      <Th>Amount</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEvents.map((item) => {
                      const selected = selectedEvent?.event_id === item.event_id;
                      const inspect = () => {
                        setSelectedEvent(item);
                        const row = replayRows.find((candidate) => candidate.event_id === item.event_id);
                        setSelectedEnvelope(row?.envelope ?? null);
                      };
                      return (
                        <tr
                          key={item.event_id}
                          className={selected ? "is-selected" : ""}
                          tabIndex={0}
                          aria-label={`Inspect ${formatEventType(item.event_type)}`}
                          onClick={inspect}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") inspect();
                          }}
                        >
                          <Td className="font-mono text-xs">{formatUtc(item.ingested_at)}</Td>
                          <Td>{formatEventType(item.event_type)}</Td>
                          <Td className="col-mono col-id">
                            <MonoId value={item.order_id} label="Order id" />
                          </Td>
                          <Td className="col-disposition">
                            <StatusBadge
                              tone={
                                item.disposition === "accepted" || item.disposition === "persisted"
                                  ? "ok"
                                  : item.disposition.includes("quarantine")
                                    ? "warn"
                                    : "neutral"
                              }
                            >
                              {formatDisposition(item.disposition)}
                            </StatusBadge>
                          </Td>
                          <Td className="col-mono">
                            {item.currency && item.total_amount ? formatMoney(item.total_amount, item.currency) : "—"}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </DataTable>
                <div className="streaming-page__pager" aria-label="Event pagination">
                  <span>
                    Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, visibleEvents.length)} of{" "}
                    {visibleEvents.length}
                  </span>
                  <nav>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="button"
                      disabled={currentPage === 1}
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
                      aria-label="Previous event page"
                    >
                      Previous
                    </Button>
                    <span aria-live="polite">
                      Page {currentPage} of {pageCount}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="button"
                      disabled={currentPage === pageCount}
                      onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                      aria-label="Next event page"
                    >
                      Next
                    </Button>
                  </nav>
                </div>
              </>
            ) : (
              <Empty>No persisted events match this filter.</Empty>
            )}
          </div>
          <EventInspector event={selectedEvent} envelope={selectedEnvelope} onClose={() => { setSelectedEvent(null); setSelectedEnvelope(null); }} />
        </div>
      </section>

      <div className="streaming-page__footer-row">
        <section className="streaming-page__footer-card">
          <div className="streaming-page__footer-head">
            <div>
              <h3>Quarantine queue</h3>
              <p>Rejected payloads remain traceable</p>
            </div>
            <StatusPill tone={stats.quarantined_records ? "warn" : "ok"}>{formatCount(stats.quarantined_records)} records</StatusPill>
          </div>
          <div className="streaming-page__footer-body">
            {inbox.length ? (
              <DataTable label="Quarantine queue">
                <thead>
                  <tr>
                    <Th>Received</Th>
                    <Th>Reason</Th>
                    <Th>Stream</Th>
                  </tr>
                </thead>
                <tbody>
                  {inbox.map((item) => (
                    <tr key={item.id}>
                      <Td className="font-mono text-xs">{formatUtc(item.received_at)}</Td>
                      <Td>{formatDisposition(item.reason_code)}</Td>
                      <Td>{formatStreamTopic(item.kafka_topic)}</Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            ) : (
              <Empty>No quarantined records returned.</Empty>
            )}
          </div>
        </section>
        <section className="streaming-page__footer-card">
          <div className="streaming-page__footer-head">
            <div>
              <h3>Delivery contract</h3>
              <p>Semantics exposed by the API</p>
            </div>
          </div>
          <div className="streaming-page__footer-body">
            <MetaList
              rows={[
                { label: "Offset commit", value: "After durable storage" },
                { label: "Duplicate event id", value: "Idempotent" },
                { label: "Conflicting business key", value: "Excluded from revenue" },
                { label: "Replay", value: "Audited and protected" },
              ]}
            />
          </div>
        </section>
      </div>

      <ScopeBar>
        Consumed outcomes {formatCount(stats.kafka_consumed_events)}. Replay requires authorization.{" "}
        {lag?.available ? `Consumer lag ${formatCount(lag.total_lag)} records.` : "Consumer lag not exposed by API."}
      </ScopeBar>
      <TechnicalDetails summary="Replay audit history">
        {replays.items.length ? (
          <DataTable label="Replay attempts">
            <thead>
              <tr>
                <Th>Requested UTC</Th>
                <Th>Outcome</Th>
                <Th>Mode</Th>
              </tr>
            </thead>
            <tbody>
              {replays.items.slice(0, 6).map((item) => (
                <tr key={item.id}>
                  <Td className="font-mono text-xs">{formatUtc(item.requested_at)}</Td>
                  <Td>{formatDisposition(item.outcome)}</Td>
                  <Td>{formatDisposition(item.mode)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <Empty>No replay attempts recorded.</Empty>
        )}
      </TechnicalDetails>
    </div>
  );
}

function MonoId({ value, label }: { value: string | null | undefined; label: string }) {
  if (!value) return <>—</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="col-id-trigger" aria-label={`${label}: ${value}`}>
          {formatShortId(value, 12)}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-sm font-mono text-xs">
        {value}
      </TooltipContent>
    </Tooltip>
  );
}