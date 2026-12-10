"use client";

import type { KeyboardEvent } from "react";

import type { RecentEvent } from "@/lib/types";
import { Empty, StatusBadge } from "@/components/ui/ops";
import { formatDisposition, formatEventType, formatShortId } from "@/lib/presentation/format";
import { formatUtc } from "@/lib/utils";

function scrollJsonOnKey(event: KeyboardEvent<HTMLPreElement>) {
  const target = event.currentTarget;
  const step = 48;
  if (event.key === "ArrowDown") {
    target.scrollTop += step;
    event.preventDefault();
  } else if (event.key === "ArrowUp") {
    target.scrollTop -= step;
    event.preventDefault();
  } else if (event.key === "PageDown") {
    target.scrollTop += target.clientHeight;
    event.preventDefault();
  } else if (event.key === "PageUp") {
    target.scrollTop -= target.clientHeight;
    event.preventDefault();
  }
}

export function EventInspector({
  event,
  envelope,
  onClose,
}: {
  event: RecentEvent | null;
  envelope: Record<string, unknown> | null;
  onClose?: () => void;
}) {
  if (!event) {
    return (
      <div className="event-inspector event-inspector-empty" role="region" aria-label="Event payload inspector">
        <header>
          <b>Payload inspector</b>
          <p>Select a row in the event stream to inspect stored fields.</p>
        </header>
        <Empty>No event selected.</Empty>
      </div>
    );
  }

  const dispositionTone =
    event.disposition === "accepted" || event.disposition === "persisted"
      ? "ok"
      : event.disposition.includes("quarantine")
        ? "warn"
        : "neutral";

  return (
    <div className="event-inspector" role="region" aria-label="Event payload inspector">
      <header>
        <div>
          <b>Payload inspector</b>
          <p className="event-inspector-id" title={event.event_id}>
            {formatShortId(event.event_id, 16)}
          </p>
        </div>
        {onClose ? (
          <button type="button" className="button" onClick={onClose} aria-label="Close inspector">
            Close
          </button>
        ) : null}
      </header>
      <dl className="event-inspector-meta">
        <div>
          <dt>Ingested</dt>
          <dd className="font-mono text-xs">{formatUtc(event.ingested_at)}</dd>
        </div>
        <div>
          <dt>Type</dt>
          <dd>{formatEventType(event.event_type)}</dd>
        </div>
        <div>
          <dt>Disposition</dt>
          <dd>
            <StatusBadge tone={dispositionTone}>{formatDisposition(event.disposition)}</StatusBadge>
          </dd>
        </div>
        <div>
          <dt>Offset</dt>
          <dd className="font-mono text-xs">
            {event.kafka_partition}:{event.kafka_offset}
          </dd>
        </div>
      </dl>
      <pre
        className="json-preview event-inspector-json"
        tabIndex={0}
        onKeyDown={scrollJsonOnKey}
        aria-label="Event payload JSON"
      >
        {JSON.stringify(envelope ?? event, null, 2)}
      </pre>
    </div>
  );
}