"use client";

import { useEffect, useMemo, useState } from "react";

import { EvaluationChart } from "@/components/ui/charts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CopyId, DataTable, Empty, ErrorState, Kpi, LoadingState, PageHeader, Panel, ScopeBar, StatusBadge, StatusPill, Td, TechnicalDetails, Th } from "@/components/ui/ops";
import { formatModelName, formatWape } from "@/lib/presentation/format";
import { ApiError, getJson } from "@/lib/api";
import { formatCount, formatUtc } from "@/lib/utils";

type Model = { run_id: string; status: string; algorithm: string; serving_strategy: string | null; decision_rationale: string | null; feature_version: string; train_start: string | null; train_end: string | null; test_start: string | null; test_end: string | null; metrics: Record<string, string | number | boolean | null> | null; warehouse_publication_id: string; trained_at: string };
type Forecast = { product_id: string; target_date: string; predicted_quantity: string; actual_quantity: string | null; kind: string };
type Anomaly = { product_id: string; activity_date: string; observed: string; baseline: string; score: string | null; flagged: boolean; detail: string };

function metricNumber(metrics: Model["metrics"], key: string): number | null {
  const value = metrics?.[key];
  if (typeof value === "number") return value;
  if (typeof value === "string" && value !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export function MlDashboard() {
  const [models, setModels] = useState<Model[] | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [forecasts, setForecasts] = useState<Forecast[]>([]);
  const [futureForecasts, setFutureForecasts] = useState<Forecast[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [product, setProduct] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [modelBody, forecastBody, futureBody, anomalyBody] = await Promise.all([
          getJson<{ available: boolean; reason: string | null; models: Model[] }>("/api/v1/ml/models?limit=8"),
          getJson<{ forecasts: Forecast[] }>("/api/v1/ml/forecasts?kind=one_step_evaluation&limit=200"),
          getJson<{ forecasts: Forecast[] }>("/api/v1/ml/forecasts?kind=forecast&limit=200"),
          getJson<{ anomalies: Anomaly[] }>("/api/v1/ml/anomalies?flagged_only=true&limit=20"),
        ]);
        if (!cancelled) { setModels(modelBody.models); setReason(modelBody.available ? null : modelBody.reason); setForecasts(forecastBody.forecasts); setFutureForecasts(futureBody.forecasts); setAnomalies(anomalyBody.anomalies); setProduct((current) => current || preferredProduct(forecastBody.forecasts) || forecastBody.forecasts[0]?.product_id || ""); setError(null); }
      } catch (caught) { if (!cancelled) setError(caught instanceof ApiError ? caught.message : "The API request failed."); }
      finally { if (!cancelled) setLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  const serving = models?.find((model) => model.status === "serving") ?? models?.find((model) => model.status === "promoted") ?? null;
  const products = useMemo(() => [...new Set(forecasts.map((row) => row.product_id))].sort(), [forecasts]);
  const series = forecasts.filter((row) => row.product_id === product).slice().sort((a, b) => a.target_date.localeCompare(b.target_date)).map((row) => ({ date: row.target_date.slice(5), actual: row.actual_quantity === null ? null : Number(row.actual_quantity), predicted: Number(row.predicted_quantity) }));
  if (loading) return <LoadingState label="Loading stored model runs…" />;
  if (!models) return <ErrorState title="Models unavailable" detail={error} />;

  const maeBaseline = serving ? metricNumber(serving.metrics, "mae_seasonal_naive") : null;
  const maeModel = serving ? metricNumber(serving.metrics, "mae_model") : null;
  const wapeBaseline = serving ? metricNumber(serving.metrics, "wape_seasonal_naive") : null;
  const wapeModel = serving ? metricNumber(serving.metrics, "wape_model") : null;
  const strategy = serving?.serving_strategy ?? null;
  const servingMae = strategy?.includes("naive") ? maeBaseline : strategy ? maeModel : null;
  const servingWape = strategy?.includes("naive") ? wapeBaseline : strategy ? wapeModel : null;
  const baselineWins = maeBaseline !== null && maeModel !== null && maeBaseline < maeModel;
  const maeMax = Math.max(maeBaseline ?? 0, maeModel ?? 0, 0.001);
  const forecastDates = futureForecasts.map((row) => row.target_date).sort();
  const forecastStart = forecastDates[0] ?? null;
  const forecastEnd = forecastDates.at(-1) ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const elapsedForecastRows = futureForecasts.filter((row) => row.target_date <= today).length;
  const currentFutureRows = futureForecasts.filter((row) => row.target_date > today).length;
  const forecastTiming = forecastStart && forecastEnd
    ? forecastStart > today
      ? "All target dates are still future"
      : forecastEnd <= today
        ? "All target dates have elapsed"
        : `${formatCount(currentFutureRows)} rows still future · ${formatCount(elapsedForecastRows)} target rows elapsed`
    : "No forecast target dates returned";

  return <div className="ml-workspace">
    <PageHeader breadcrumb="Machine Learning" title="Machine learning" description="Honest holdout evaluation, serving strategy disclosure, and forecast limitations." aside={strategy ? <StatusPill tone="info">{formatStrategy(strategy)}</StatusPill> : undefined} />
    {serving ? <section className="ml-hero" aria-label="Active forecasting strategy"><div className="model-mark">ML</div><div><span className="text-xs uppercase tracking-wide text-[var(--muted)]">Serving strategy</span><h2 className="text-2xl font-semibold mt-1">{formatStrategy(strategy ?? serving.algorithm)}</h2><p className="model-rationale">{serving.decision_rationale ?? "Serving strategy is recorded with the model run."}</p></div><StatusPill tone="ok">Serving</StatusPill></section> : <Empty>{reason ?? "Training has not produced a serving run."}</Empty>}
    {serving ? <>
      <div className="kpi-grid"><Kpi label="Forecast rows" value={formatCount(forecasts.length)} footnote={`${products.length} technical product IDs`} /><Kpi label="Serving model MAE" value={servingMae?.toFixed(3) ?? "—"} footnote={strategy ? formatStrategy(strategy) : "Not recorded"} tone="green" /><Kpi label="Serving WAPE" value={formatWape(servingWape)} footnote="Held-out evaluation ratio" tone="cyan" /><Kpi label="Evaluation rows" value={formatCount(metricNumber(serving.metrics, "test_rows"))} footnote={`Train ${formatCount(metricNumber(serving.metrics, "train_rows"))}`} tone="amber" /></div>
      <section className="forecast-timing card" aria-label="Forecast timing">
        <div><span>Model cutoff</span><b>{serving.train_end ?? "—"}</b><small>Last training date</small></div>
        <div><span>Evaluation period</span><b>{serving.test_start ?? "—"} → {serving.test_end ?? "—"}</b><small>Chronological holdout</small></div>
        <div><span>Forecast generated</span><b>{formatInstant(serving.trained_at)}</b><small>{formatFreshness(serving.trained_at)}</small></div>
        <div><span>Target period</span><b>{forecastStart ?? "—"} → {forecastEnd ?? "—"}</b><small>Post-cutoff forecast rows</small></div>
        <div><span>Relative to today</span><b>{forecastTiming}</b><small>Today {today} · {formatStrategy(strategy ?? "unknown")}</small></div>
      </section>
      <div className="two-col ml-charts"><Panel title="Actual, predicted and evaluated demand" detail="Historical holdout · one-step evaluation rows (not live predictions)"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><StatusPill tone="info">{products.length} products</StatusPill><div className="ml-product-select"><span>Product</span><Select value={product} onValueChange={setProduct}><SelectTrigger className="shell-select w-[200px]" aria-label="Evaluation product"><SelectValue /></SelectTrigger><SelectContent className="shell-select-content">{products.map((id) => <SelectItem key={id} value={id}>{formatProductLabel(id)}</SelectItem>)}</SelectContent></Select></div></div>{series.length ? <EvaluationChart points={series} /> : <Empty>No one-step rows are stored for this product.</Empty>}</Panel><Panel title="Model comparison" detail="Measured holdout error; lower is better"><div className="model-compare"><div><span>Seasonal naive <StatusPill tone={baselineWins ? "ok" : "info"}>{baselineWins ? "Serving" : "Baseline"}</StatusPill></span><b>{maeBaseline?.toFixed(3) ?? "—"} MAE</b><div><i style={{ width: `${maeBaseline === null ? 0 : Math.max(8, maeBaseline / maeMax * 100)}%` }} /></div></div><div><span>{formatAlgorithm(serving.algorithm)} <StatusPill tone="info">Candidate</StatusPill></span><b>{maeModel?.toFixed(3) ?? "—"} MAE</b><div><i style={{ width: `${maeModel === null ? 0 : Math.max(8, maeModel / maeMax * 100)}%` }} /></div></div></div><p className="evaluation-note">Selection uses measured holdout MAE. Missing future or evaluation values are not substituted.</p>{wapeBaseline !== null && wapeModel !== null ? <p className="text-xs text-[var(--muted)]">WAPE · baseline {formatWape(wapeBaseline)} · candidate {formatWape(wapeModel)}</p> : null}</Panel></div>
      <ScopeBar>Synthetic training history limits how far these scores generalize. {serving.decision_rationale ?? ""}</ScopeBar>
      <div className="two-col"><Panel title="Evaluation results" detail="Stored one-step rows · technical IDs remain copyable through the underlying value"><DataTable label="Evaluation results"><thead><tr><Th>Product ID</Th><Th>Date</Th><Th>Actual</Th><Th>Predicted</Th><Th>Kind</Th></tr></thead><tbody>{forecasts.slice(0, 20).map((row) => <tr key={`${row.product_id}-${row.target_date}`}><Td className="font-mono text-xs" title={row.product_id}>{formatProductId(row.product_id)}</Td><Td>{row.target_date}</Td><Td>{row.actual_quantity ?? "—"}</Td><Td>{row.predicted_quantity}</Td><Td><StatusBadge tone="neutral">Evaluation</StatusBadge></Td></tr>)}</tbody></DataTable></Panel><Panel title="Model run history" detail="Training/evaluation records, with serving state explicit"><DataTable label="Model runs"><thead><tr><Th>Run</Th><Th>Algorithm</Th><Th>Status</Th><Th>Serving</Th><Th>Trained</Th></tr></thead><tbody>{models.map((model) => <tr key={model.run_id}><Td><CopyId value={model.run_id} /></Td><Td>{formatAlgorithm(model.algorithm)}</Td><Td><StatusBadge tone={model.status === "serving" || model.status === "promoted" ? "ok" : "neutral"}>{model.status}</StatusBadge></Td><Td>{model.run_id === serving.run_id ? "Current" : "—"}</Td><Td title={model.trained_at}>{formatInstant(model.trained_at)}</Td></tr>)}</tbody></DataTable></Panel></div>
      <Panel title="Forecasts after model cutoff" detail={`Recursive rows returned by the model API · ${forecastTiming}`}><>{futureForecasts.length ? <DataTable label="Forecasts after model cutoff"><thead><tr><Th>Product ID</Th><Th>Target date</Th><Th>Predicted quantity</Th><Th>Relative to today</Th></tr></thead><tbody>{futureForecasts.slice(0, 20).map((row) => <tr key={`${row.product_id}-${row.target_date}`}><Td className="font-mono text-xs" title={row.product_id}>{formatProductId(row.product_id)}</Td><Td>{row.target_date}</Td><Td>{row.predicted_quantity}</Td><Td><StatusBadge tone={row.target_date > today ? "ok" : "neutral"}>{row.target_date > today ? "Still future" : "Target elapsed"}</StatusBadge></Td></tr>)}</tbody></DataTable> : <Empty>No post-cutoff forecast rows are available from the model API.</Empty>}</></Panel>
      <TechnicalDetails summary="Model lineage"><p>Run <CopyId value={serving.run_id} /></p><p>Training publication <CopyId value={serving.warehouse_publication_id} /></p><p className="text-xs text-[var(--muted)]">Features {serving.feature_version}. Train {serving.train_start} to {serving.train_end}.</p></TechnicalDetails>
    </> : null}
    <Panel title="Statistical anomalies" detail="Flagged anomalies from observed history"><>{anomalies.length ? <DataTable label="Flagged anomalies"><thead><tr><Th>Date</Th><Th>Product</Th><Th>Observed</Th><Th>Baseline</Th><Th>Score</Th></tr></thead><tbody>{anomalies.map((row) => <tr key={`${row.product_id}-${row.activity_date}`}><Td>{row.activity_date}</Td><Td className="font-mono text-xs">{row.product_id}</Td><Td>{row.observed}</Td><Td>{row.baseline}</Td><Td>{row.score ?? "—"}</Td></tr>)}</tbody></DataTable> : <Empty>No flagged anomalies are stored for the returned page.</Empty>}</></Panel>
  </div>;
}

function formatAlgorithm(value: string) {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes("hist_gradient") || normalized.includes("histgradient")) {
    return formatModelName("hist_gradient_boosting");
  }
  return formatModelName(value);
}
function formatProductLabel(value: string) {
  const label = value.replace(/^prd_/, "").replaceAll("_", " ");
  return label.replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function formatStrategy(value: string) {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes("hist_gradient") || normalized === "hist_gradient_boosting") {
    return formatModelName("hist_gradient_boosting");
  }
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function formatProductId(value: string) { return value.replace(/^prd_/, ""); }
function formatInstant(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : formatUtc(value).replace(" UTC", ""); }
function formatFreshness(value: string) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Freshness unavailable";
  const ageMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (ageMinutes < 1) return "Generated less than 1 minute ago";
  if (ageMinutes < 60) return `Generated ${ageMinutes} minutes ago`;
  const hours = Math.floor(ageMinutes / 60);
  return `Generated ${hours} hour${hours === 1 ? "" : "s"} ago`;
}
function preferredProduct(rows: Forecast[]) { return rows.find((row) => row.actual_quantity !== null && Number(row.actual_quantity) > 0)?.product_id ?? rows.find((row) => Number(row.predicted_quantity) > 0)?.product_id ?? null; }
