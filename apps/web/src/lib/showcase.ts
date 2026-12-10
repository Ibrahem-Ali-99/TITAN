export const SHOWCASE_MODE = process.env.NEXT_PUBLIC_SHOWCASE_MODE === "replay";

export const SHOWCASE_BASE_PATH = (process.env.NEXT_PUBLIC_SHOWCASE_BASE_PATH ?? "").replace(/\/$/, "");

export type ShowcaseManifest = {
  source_commit: string;
  recorded_at: string;
  dataset: {
    profile: string;
    history_days: number;
    seed: number;
  };
  publication: {
    warehouse_publication_id: string | null;
    silver_publication_id: string | null;
    ready: boolean;
  };
  methodology: string;
  fixture_hashes: {
    snapshot_sha256: string;
    replay_sha256: string;
  };
};

export type SnapshotEntry = { status: number; body: unknown };

export type ShowcaseSnapshot = {
  manifest: ShowcaseManifest;
  responses: Record<string, SnapshotEntry>;
};

let snapshotPromise: Promise<ShowcaseSnapshot> | null = null;
let manifestPromise: Promise<ShowcaseManifest> | null = null;
let replayLinesPromise: Promise<string[]> | null = null;

function assetUrl(name: string) {
  return `${SHOWCASE_BASE_PATH}/showcase/${name}`;
}

export function showcaseNowIso(): string {
  const frozen = process.env.NEXT_PUBLIC_SHOWCASE_RECORDED_AT;
  return frozen ?? new Date().toISOString();
}

export async function loadShowcaseManifest(): Promise<ShowcaseManifest> {
  if (!SHOWCASE_MODE) {
    throw new Error("showcase manifest requested outside showcase mode");
  }
  manifestPromise ??= fetch(assetUrl("manifest.json"), { cache: "force-cache" })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`showcase manifest missing (${response.status})`);
      }
      return response.json() as Promise<ShowcaseManifest>;
    });
  return manifestPromise;
}

export async function loadShowcaseSnapshot(): Promise<ShowcaseSnapshot> {
  if (!SHOWCASE_MODE) {
    throw new Error("showcase snapshot requested outside showcase mode");
  }
  snapshotPromise ??= fetch(assetUrl("snapshot.json"), { cache: "force-cache" }).then(async (response) => {
    if (!response.ok) {
      throw new Error(`showcase snapshot missing (${response.status})`);
    }
    const body = (await response.json()) as ShowcaseSnapshot;
    if (!body.responses || !body.manifest) {
      throw new Error("showcase snapshot shape invalid");
    }
    return body;
  });
  return snapshotPromise;
}

/** Sort query keys so recorder keys and runtime requests match regardless of param order. */
export function canonicalRequestPath(pathWithQuery: string): string {
  const question = pathWithQuery.indexOf("?");
  if (question === -1) {
    return pathWithQuery;
  }
  const pathname = pathWithQuery.slice(0, question);
  const params = new URLSearchParams(pathWithQuery.slice(question + 1));
  const parts = [...params.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`);
  const query = parts.join("&");
  return query ? `${pathname}?${query}` : pathname;
}

export function snapshotKey(method: string, pathWithQuery: string): string {
  return `${method.toUpperCase()} ${canonicalRequestPath(pathWithQuery)}`;
}

export async function loadReplayLines(): Promise<string[]> {
  if (!SHOWCASE_MODE) {
    throw new Error("replay bundle requested outside showcase mode");
  }
  replayLinesPromise ??= fetch(assetUrl("event-replay.jsonl"), { cache: "force-cache" }).then(async (response) => {
    if (!response.ok) {
      throw new Error(`event replay bundle missing (${response.status})`);
    }
    const text = await response.text();
    return text.split("\n").filter(Boolean);
  });
  return replayLinesPromise;
}

export function refreshIntervalMs(defaultMs: number): number | null {
  return SHOWCASE_MODE ? null : defaultMs;
}