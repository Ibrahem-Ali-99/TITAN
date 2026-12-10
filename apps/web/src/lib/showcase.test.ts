import assert from "node:assert/strict";
import test from "node:test";

import { snapshotKey } from "./showcase.ts";

test("snapshotKey normalizes GET lookup paths", () => {
  assert.equal(snapshotKey("GET", "/api/v1/ingestion/stats"), "GET /api/v1/ingestion/stats");
  assert.equal(snapshotKey("get", "/api/health/ready"), "GET /api/health/ready");
  assert.equal(
    snapshotKey("GET", "/api/v1/analytics/revenue?grain=day&currency=EUR&limit=60"),
    "GET /api/v1/analytics/revenue?currency=EUR&grain=day&limit=60",
  );
});