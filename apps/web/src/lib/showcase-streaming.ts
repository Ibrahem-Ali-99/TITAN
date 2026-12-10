import { loadReplayLines } from "@/lib/showcase";
import type { RecentEvent } from "@/lib/types";

export type ReplayEvent = {
  event_id: string;
  event_type: string;
  disposition: string;
  kafka_topic: string;
  kafka_partition: number;
  kafka_offset: number;
  ingested_at: string;
  envelope: Record<string, unknown> | null;
};

export function toRecentEvent(row: ReplayEvent): RecentEvent {
  const envelope = row.envelope ?? {};
  const payload = (envelope.payload as Record<string, unknown> | undefined) ?? {};
  const source = typeof envelope.source === "string" ? envelope.source : "recorded.showcase";
  const currency = typeof payload.currency === "string" ? payload.currency : null;
  const totalAmount =
    payload.total_amount != null
      ? String(payload.total_amount)
      : payload.amount != null
        ? String(payload.amount)
        : null;
  return {
    event_id: row.event_id,
    event_type: row.event_type,
    schema_version: typeof envelope.schema_version === "number" ? envelope.schema_version : 1,
    disposition: row.disposition,
    order_id: typeof payload.order_id === "string" ? payload.order_id : null,
    ingested_at: row.ingested_at,
    occurred_at: typeof envelope.occurred_at === "string" ? envelope.occurred_at : row.ingested_at,
    source,
    currency,
    total_amount: totalAmount,
    synthetic: source.includes("synthetic"),
    kafka_topic: row.kafka_topic,
    kafka_partition: row.kafka_partition,
    kafka_offset: Number(row.kafka_offset),
  };
}

export async function loadReplayEvents(): Promise<ReplayEvent[]> {
  const lines = await loadReplayLines();
  return lines.map((line) => JSON.parse(line) as ReplayEvent);
}