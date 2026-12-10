"use client";

import type { KeyboardEvent } from "react";

import { StatusBadge, statusToneFromState } from "@/components/status-badge";
import type { RecentEvent } from "@/lib/types";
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
      <p className="text-muted-foreground text-sm">Select a row in the event stream to inspect stored fields.</p>
    );
  }

  const dispositionTone =
    event.disposition === "accepted" || event.disposition === "persisted"
      ? "ok"
      : event.disposition.includes("quarantine")
        ? "warn"
        : statusToneFromState(event.disposition);

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs">Ingested</dt>
          <dd className="font-mono text-xs">{formatUtc(event.ingested_at)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Type</dt>
          <dd>{formatEventType(event.event_type)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Disposition</dt>
          <dd>
            <StatusBadge tone={dispositionTone}>{formatDisposition(event.disposition)}</StatusBadge>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Kafka offset</dt>
          <dd className="font-mono text-xs">
            {event.kafka_partition}:{event.kafka_offset}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-muted-foreground text-xs">Event id</dt>
          <dd className="font-mono text-xs break-all" title={event.event_id}>
            {formatShortId(event.event_id, 24)}
          </dd>
        </div>
      </dl>
      <pre
        className="bg-muted max-h-[min(60vh,420px)] overflow-auto rounded-lg border p-3 font-mono text-xs"
        tabIndex={0}
        onKeyDown={scrollJsonOnKey}
        aria-label="Event payload JSON"
      >
        {JSON.stringify(envelope ?? event, null, 2)}
      </pre>
      {onClose ? (
        <p className="text-muted-foreground text-xs">Close the panel to return to the event table.</p>
      ) : null}
    </div>
  );
}