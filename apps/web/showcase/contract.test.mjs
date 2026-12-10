import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.join(here, "fixtures");
const manifestSpec = JSON.parse(fs.readFileSync(path.join(here, "api-manifest.json"), "utf8"));

function stableQuery(query) {
  return Object.keys(query)
    .sort()
    .map((key) => {
      const value = query[key];
      if (typeof value === "boolean") return `${key}=${value ? "true" : "false"}`;
      return `${key}=${value}`;
    })
    .join("&");
}

function keysFromSpec() {
  const keys = [];
  for (const item of manifestSpec.endpoints) {
    if (item.queryVariants) {
      for (const query of item.queryVariants) {
        keys.push(`GET ${item.path}?${stableQuery(query)}`);
      }
      continue;
    }
    const query = item.query ?? {};
    const qs = Object.keys(query).length ? `?${stableQuery(query)}` : "";
    keys.push(`GET ${item.path}${qs}`);
  }
  return keys;
}

test("showcase snapshot includes required static endpoints", () => {
  const snapshotPath = path.join(fixtures, "snapshot.json");
  assert.ok(fs.existsSync(snapshotPath), "snapshot.json missing; run record_showcase_snapshot.py");
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
  for (const key of keysFromSpec()) {
    assert.ok(snapshot.responses?.[key], `missing fixture ${key}`);
    assert.equal(snapshot.responses[key].status, 200, `${key} status`);
  }
  assert.ok(snapshot.manifest?.fixture_hashes?.snapshot_sha256);
});

test("event replay bundle is non-empty jsonl", () => {
  const replay = fs.readFileSync(path.join(fixtures, "event-replay.jsonl"), "utf8").trim();
  assert.ok(replay.length > 0);
  assert.ok(JSON.parse(replay.split("\n")[0]).event_id);
});