const EVENT_LABELS: Record<string, string> = {
  order_created: "Order created",
  payment_completed: "Payment completed",
  inventory_updated: "Inventory updated",
};

const JOB_LABELS: Record<string, string> = {
  warehouse_load: "Warehouse load",
  warehouse_models: "Warehouse models",
  quality_gate: "Quality gate",
  bronze_ingest: "Bronze ingest",
  silver_curate: "Silver curation",
};

const MODEL_LABELS: Record<string, string> = {
  hist_gradient_boosting: "Histogram Gradient Boosting",
  ridge_regression: "Ridge regression",
  naive_seasonal: "Naive seasonal",
};

const SERVICE_LABELS: Record<string, string> = {
  postgres: "PostgreSQL",
  kafka: "Kafka",
  clickhouse: "ClickHouse",
  minio: "MinIO",
  redis: "Redis",
  api: "API",
};

/** Turn snake_case / kebab identifiers into title-style labels for UI. */
export function formatIdentifier(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "—";
  const normalized = trimmed.toLowerCase();
  if (EVENT_LABELS[normalized]) return EVENT_LABELS[normalized];
  if (JOB_LABELS[normalized]) return JOB_LABELS[normalized];
  if (MODEL_LABELS[normalized]) return MODEL_LABELS[normalized];
  if (SERVICE_LABELS[normalized]) return SERVICE_LABELS[normalized];
  return trimmed
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatEventType(value: string): string {
  return EVENT_LABELS[value] ?? formatIdentifier(value);
}

export function formatJobName(value: string): string {
  return JOB_LABELS[value] ?? formatIdentifier(value);
}

export function formatModelName(value: string): string {
  return MODEL_LABELS[value] ?? formatIdentifier(value);
}

export function formatServiceName(value: string): string {
  return SERVICE_LABELS[value] ?? formatIdentifier(value);
}

export function formatDisposition(value: string): string {
  return formatIdentifier(value);
}

export function formatStreamTopic(topic: string): string {
  const name = topic.toLowerCase();
  if (name.includes("order")) return "Order events";
  if (name.includes("payment")) return "Payment events";
  if (name.includes("inventory")) return "Inventory events";
  return formatIdentifier(topic);
}

/** Human-facing publication label; full UUID belongs in technical details only. */
/** Abbreviate long technical identifiers for dense tables; use title or tooltip for the full value. */
export function formatShortId(value: string | null | undefined, visible = 10): string {
  if (!value) return "—";
  const trimmed = value.trim();
  if (trimmed.length <= visible + 1) return trimmed;
  return `${trimmed.slice(0, visible)}…`;
}

const DATASET_LABELS: Record<string, string> = {
  wh_active: "Warehouse serving",
  wh_orders: "Warehouse orders",
  wh_order_items: "Warehouse order items",
  wh_payments: "Warehouse payments",
  commerce_events: "Commerce events",
};

const SEVERITY_LABELS: Record<string, string> = {
  informational: "Informational",
  major: "Major",
  critical: "Critical",
};

export function formatDatasetLabel(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (DATASET_LABELS[normalized]) return DATASET_LABELS[normalized];
  return formatIdentifier(value);
}

export function formatSeverityLabel(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (SEVERITY_LABELS[normalized]) return SEVERITY_LABELS[normalized];
  return formatIdentifier(value);
}

/** Format WAPE stored as a ratio (0–1) or already as a percent-scale number. */
export function formatWape(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const percent = value <= 1 && value >= 0 ? value * 100 : value;
  return `${percent.toFixed(1)}%`;
}

export function formatPublicationSummary(
  publicationId: string | null | undefined,
  options?: { recordedAt?: string | null; kind?: "warehouse" | "silver" },
): string {
  if (!publicationId) return "No active publication";
  const kind = options?.kind === "silver" ? "Silver lineage" : "Warehouse snapshot";
  const shortRef = publicationId.slice(0, 8);
  const recorded = options?.recordedAt?.slice(0, 10);
  if (recorded) return `${kind} recorded ${recorded} · ref ${shortRef}…`;
  return `${kind} · ref ${shortRef}…`;
}