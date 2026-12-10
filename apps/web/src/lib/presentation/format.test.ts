import assert from "node:assert/strict";
import { test } from "node:test";

import {
  formatDatasetLabel,
  formatEventType,
  formatIdentifier,
  formatJobName,
  formatModelName,
  formatSeverityLabel,
  formatShortId,
} from "./format.ts";

test("formatIdentifier maps known jobs and falls back to title case", () => {
  assert.equal(formatJobName("warehouse_load"), "Warehouse load");
  assert.equal(formatModelName("hist_gradient_boosting"), "Histogram Gradient Boosting");
  assert.equal(formatEventType("order_created"), "Order created");
  assert.equal(formatIdentifier("quality_gate"), "Quality gate");
  assert.equal(formatIdentifier("custom_metric_name"), "Custom Metric Name");
});

test("formatShortId abbreviates long identifiers", () => {
  assert.equal(formatShortId(null), "—");
  assert.equal(formatShortId("short"), "short");
  assert.equal(formatShortId("evt-0123456789abcdef"), "evt-012345…");
});

test("formatDatasetLabel and formatSeverityLabel use human-readable names", () => {
  assert.equal(formatDatasetLabel("wh_order_items"), "Warehouse order items");
  assert.equal(formatDatasetLabel("wh_orders"), "Warehouse orders");
  assert.equal(formatSeverityLabel("informational"), "Informational");
  assert.equal(formatSeverityLabel("major"), "Major");
  assert.equal(formatSeverityLabel("critical"), "Critical");
});