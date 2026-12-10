import { loadShowcaseSnapshot, SHOWCASE_MODE, snapshotKey } from "@/lib/showcase";
import type { HealthReady, IngestionStats, RecentEventsResponse } from "@/lib/types";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

/** Direct API and showcase fixtures use `/health/ready`; the Next proxy uses `/api/health/ready`. */
export function healthReadyPath(): string {
  if (SHOWCASE_MODE || API_BASE_URL) {
    return "/health/ready";
  }
  return "/api/health/ready";
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function pathForLookup(requestPath: string): string {
  if (requestPath.startsWith("http")) {
    const url = new URL(requestPath);
    return `${url.pathname}${url.search}`;
  }
  return requestPath.startsWith("/") ? requestPath : `/${requestPath}`;
}

export async function getJson<T>(path: string): Promise<T> {
  const lookup = pathForLookup(path);
  if (SHOWCASE_MODE) {
    const snapshot = await loadShowcaseSnapshot();
    const key = snapshotKey("GET", lookup);
    const hit = snapshot.responses[key];
    if (!hit) {
      throw new ApiError(`showcase fixture missing for ${key}`, 503);
    }
    if (hit.status < 200 || hit.status >= 300) {
      throw new ApiError(typeof hit.body === "string" ? hit.body : JSON.stringify(hit.body), hit.status);
    }
    if (typeof hit.body === "string") {
      return JSON.parse(hit.body) as T;
    }
    return hit.body as T;
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new ApiError(text || `HTTP ${response.status}`, response.status);
  }
  return JSON.parse(text) as T;
}

export async function postShowcaseSimulated(action: string): Promise<{ simulated: true; detail: string }> {
  if (!SHOWCASE_MODE) {
    throw new Error("postShowcaseSimulated called outside showcase mode");
  }
  return { simulated: true, detail: action };
}

export function fetchOverview() {
  return Promise.all([
    getJson<HealthReady>(healthReadyPath()),
    getJson<IngestionStats>("/api/v1/ingestion/stats"),
    getJson<RecentEventsResponse>("/api/v1/events/recent?limit=20"),
  ] as const);
}
