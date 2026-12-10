"use client";

import { useEffect, useMemo, useState } from "react";

import { PageFrame, PageSection } from "@/components/page-frame";
import { StatusBadge, type StatusTone } from "@/components/status-badge";
import { EvaluationChart } from "@/components/ui/charts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CopyId } from "@/components/copy-id";

import { formatModelName, formatWape } from "@/lib/presentation/format";
import { ApiError, getJson } from "@/lib/api";
import { formatCount, formatUtc } from "@/lib/utils";

type Model = {
  run_id: string;
  status: string;
  algorithm: string;
  serving_strategy: string | null;
  decision_rationale: string | null;
  feature_version: string;
  train_start: string | null;
  train_end: string | null;
  test_start: string | null;
  test_end: string | null;
  metrics: Record<string, string | number | boolean | null> | null;
  warehouse_publication_id: string;
  trained_at: string;
};
type Forecast = {
  product_id: string;
  target_date: string;
  predicted_quantity: string;
  actual_quantity: string | null;
  kind: string;
};
type Anomaly = {
  product_id: string;
  activity_date: string;
  observed: string;
  baseline: string;
  score: string | null;
  flagged: boolean;
  detail: string;
};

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
        if (!cancelled) {
          setModels(modelBody.models);
          setReason(modelBody.available ? null : modelBody.reason);
          setForecasts(forecastBody.forecasts);
          setFutureForecasts(futureBody.forecasts);
          setAnomalies(anomalyBody.anomalies);
          setProduct(
            (current) =>
              current || preferredProduct(forecastBody.forecasts) || forecastBody.forecasts[0]?.product_id || "",
          );
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : "The API request failed.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const serving = models?.find((model) => model.status === "serving") ?? models?.find((model) => model.status === "promoted") ?? null;
  const products = useMemo(() => [...new Set(forecasts.map((row) => row.product_id))].sort(), [forecasts]);
  const series = forecasts
    .filter((row) => row.product_id === product)
    .slice()
    .sort((a, b) => a.target_date.localeCompare(b.target_date))
    .map((row) => ({
      date: row.target_date.slice(5),
      actual: row.actual_quantity === null ? null : Number(row.actual_quantity),
      predicted: Number(row.predicted_quantity),
    }));

  if (loading) {
    return (
      <PageFrame title="Machine learning" description="Loading stored model runs…">
        <PageSection className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton className="h-28 rounded-xl" key={index} />
          ))}
        </PageSection>
      </PageFrame>
    );
  }

  if (!models) {
    return (
      <PageFrame title="Machine learning" description="Honest holdout evaluation, serving strategy disclosure, and forecast limitations.">
        <PageSection>
          <Alert variant="destructive">
            <AlertTitle>Models unavailable</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </PageSection>
      </PageFrame>
    );
  }

  const maeBaseline = serving ? metricNumber(serving.metrics, "mae_seasonal_naive") : null;
  const maeModel = serving ? metricNumber(serving.metrics, "mae_model") : null;
  const wapeBaseline = serving ? metricNumber(serving.metrics, "wape_seasonal_naive") : null;
  const wapeModel = serving ? metricNumber(serving.metrics, "wape_model") : null;
  const strategy = serving?.serving_strategy ?? null;
  const servingMae = strategy?.includes("naive") ? maeBaseline : strategy ? maeModel : null;
  const servingWape = strategy?.includes("naive") ? wapeBaseline : strategy ? wapeModel : null;
  const baselineWins = maeBaseline !== null && maeModel !== null && maeBaseline < maeModel;
  const wapeMax = Math.max(wapeBaseline ?? 0, wapeModel ?? 0, 0.001);
  const forecastDates = futureForecasts.map((row) => row.target_date).sort();
  const forecastStart = forecastDates[0] ?? null;
  const forecastEnd = forecastDates.at(-1) ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const elapsedForecastRows = futureForecasts.filter((row) => row.target_date <= today).length;
  const currentFutureRows = futureForecasts.filter((row) => row.target_date > today).length;
  const forecastTiming =
    forecastStart && forecastEnd
      ? forecastStart > today
        ? "All target dates are still future"
        : forecastEnd <= today
          ? "All target dates have elapsed"
          : `${formatCount(currentFutureRows)} rows still future · ${formatCount(elapsedForecastRows)} target rows elapsed`
      : "No forecast target dates returned";

  const strategyLabel = strategy ? formatStrategy(strategy) : null;

  return (
    <PageFrame
      title="Machine learning"
      description="Honest holdout evaluation, serving strategy disclosure, and forecast limitations."
      aside={
        strategyLabel ? (
          <StatusBadge tone="info">{strategyLabel}</StatusBadge>
        ) : undefined
      }
    >
      <PageSection className="flex flex-col gap-4">
        {!serving ? (
          <Alert>
            <AlertTitle>No serving model</AlertTitle>
            <AlertDescription>{reason ?? "Training has not produced a serving run."}</AlertDescription>
          </Alert>
        ) : (
          <>
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                <div className="flex flex-col gap-2">
                  <CardDescription>Serving strategy</CardDescription>
                  <CardTitle className="text-2xl">{formatStrategy(strategy ?? serving.algorithm)}</CardTitle>
                  <p className="text-muted-foreground max-w-2xl text-sm">
                    {serving.decision_rationale ?? "Serving strategy is recorded with the model run."}
                  </p>
                </div>
                <StatusBadge tone="ok">Serving</StatusBadge>
              </CardHeader>
            </Card>

            <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:shadow-xs sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="Forecast rows" value={formatCount(forecasts.length)} footnote={`${products.length} technical product IDs`} />
              <MetricCard label="Serving model MAE" value={servingMae?.toFixed(3) ?? "—"} footnote={strategyLabel ?? "Not recorded"} tone="ok" />
              <MetricCard label="Serving WAPE" value={formatWape(servingWape)} footnote="Held-out evaluation ratio" tone="info" />
              <MetricCard
                label="Evaluation rows"
                value={formatCount(metricNumber(serving.metrics, "test_rows"))}
                footnote={`Train ${formatCount(metricNumber(serving.metrics, "train_rows"))}`}
                tone="warn"
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Actual, predicted and evaluated demand</CardTitle>
                  <CardDescription>Historical holdout · one-step evaluation rows (not live predictions)</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <StatusBadge tone="info">{products.length} products</StatusBadge>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="ml-product-select" className="text-xs">
                        Product
                      </Label>
                      <Select value={product} onValueChange={setProduct}>
                        <SelectTrigger id="ml-product-select" className="w-[220px]" aria-label="Evaluation product">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {products.map((id) => (
                              <SelectItem key={id} value={id}>
                                {formatProductLabel(id)}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {series.length ? (
                    <EvaluationChart points={series} />
                  ) : (
                    <p className="text-muted-foreground text-sm">No one-step rows are stored for this product.</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Model comparison</CardTitle>
                  <CardDescription>Measured holdout WAPE; lower is better</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <CompareBar
                    label="Seasonal naive"
                    badge={baselineWins ? "Serving" : "Baseline"}
                    badgeTone={baselineWins ? "ok" : "info"}
                    value={formatWape(wapeBaseline)}
                    widthPct={wapeBaseline === null ? 0 : Math.max(8, (wapeBaseline / wapeMax) * 100)}
                  />
                  <CompareBar
                    label={formatAlgorithm(serving.algorithm)}
                    badge="Candidate"
                    badgeTone="info"
                    value={formatWape(wapeModel)}
                    widthPct={wapeModel === null ? 0 : Math.max(8, (wapeModel / wapeMax) * 100)}
                  />
                  <p className="text-muted-foreground text-xs">
                    Selection uses measured holdout MAE. Missing future or evaluation values are not substituted.
                    {maeBaseline !== null && maeModel !== null
                      ? ` MAE · baseline ${maeBaseline.toFixed(3)} · candidate ${maeModel.toFixed(3)}.`
                      : ""}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card className="gap-0 py-3">
              <CardHeader className="gap-1 pb-2">
                <CardTitle className="text-base">Forecast timing</CardTitle>
                <CardDescription>Holdout vs post-cutoff scope · {forecastTiming}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <TimingCell label="Cutoff" value={serving.train_end ?? "—"} detail="Train end" />
                <TimingCell
                  label="Evaluation"
                  value={`${serving.test_start ?? "—"} → ${serving.test_end ?? "—"}`}
                  detail="Holdout"
                />
                <TimingCell
                  label="Targets"
                  value={`${forecastStart ?? "—"} → ${forecastEnd ?? "—"}`}
                  detail="Post-cutoff"
                />
                <TimingCell label="Generated" value={formatInstant(serving.trained_at)} detail={formatFreshness(serving.trained_at)} />
              </CardContent>
            </Card>

            <Alert>
              <AlertTitle>Evaluation scope</AlertTitle>
              <AlertDescription>
                Holdout scores apply to this demonstration dataset and should not be generalized beyond it.{" "}
                {serving.decision_rationale ?? "Serving rationale is recorded on the model run."}
              </AlertDescription>
            </Alert>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Evaluation results</CardTitle>
                  <CardDescription>Stored one-step rows · technical IDs remain copyable</CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product ID</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Actual</TableHead>
                        <TableHead>Predicted</TableHead>
                        <TableHead>Kind</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {forecasts.slice(0, 20).map((row) => (
                        <TableRow key={`${row.product_id}-${row.target_date}`}>
                          <TableCell className="font-mono text-xs" title={row.product_id}>
                            {formatProductId(row.product_id)}
                          </TableCell>
                          <TableCell>{row.target_date}</TableCell>
                          <TableCell>{row.actual_quantity ?? "—"}</TableCell>
                          <TableCell className="tabular-nums">{row.predicted_quantity}</TableCell>
                          <TableCell>
                            <StatusBadge tone="neutral">Evaluation</StatusBadge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Model run history</CardTitle>
                  <CardDescription>Training/evaluation records, with serving state explicit</CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Run</TableHead>
                        <TableHead>Algorithm</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Serving</TableHead>
                        <TableHead>Trained</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {models.map((model) => (
                        <TableRow key={model.run_id}>
                          <TableCell>
                            <CopyId value={model.run_id} />
                          </TableCell>
                          <TableCell>{formatAlgorithm(model.algorithm)}</TableCell>
                          <TableCell>
                            <StatusBadge tone={model.status === "serving" || model.status === "promoted" ? "ok" : "neutral"}>
                              {model.status}
                            </StatusBadge>
                          </TableCell>
                          <TableCell>{model.run_id === serving.run_id ? "Current" : "—"}</TableCell>
                          <TableCell className="text-sm" title={model.trained_at}>
                            {formatInstant(model.trained_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Forecasts after model cutoff</CardTitle>
                <CardDescription>Recursive rows returned by the model API · {forecastTiming}</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {futureForecasts.length ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product ID</TableHead>
                        <TableHead>Target date</TableHead>
                        <TableHead>Predicted quantity</TableHead>
                        <TableHead>Relative to today</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {futureForecasts.slice(0, 20).map((row) => (
                        <TableRow key={`${row.product_id}-${row.target_date}`}>
                          <TableCell className="font-mono text-xs" title={row.product_id}>
                            {formatProductId(row.product_id)}
                          </TableCell>
                          <TableCell>{row.target_date}</TableCell>
                          <TableCell className="tabular-nums">{row.predicted_quantity}</TableCell>
                          <TableCell>
                            <StatusBadge tone={row.target_date > today ? "ok" : "neutral"}>
                              {row.target_date > today ? "Still future" : "Target elapsed"}
                            </StatusBadge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-muted-foreground text-sm">No post-cutoff forecast rows are available from the model API.</p>
                )}
              </CardContent>
            </Card>

            <Accordion type="single" collapsible className="rounded-lg border px-4">
              <AccordionItem value="lineage">
                <AccordionTrigger className="text-sm">Model lineage</AccordionTrigger>
                <AccordionContent className="flex flex-col gap-2 text-sm">
                  <p>
                    Run <CopyId value={serving.run_id} />
                  </p>
                  <p>
                    Training publication <CopyId value={serving.warehouse_publication_id} />
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Features {serving.feature_version}. Train {serving.train_start} to {serving.train_end}.
                  </p>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Statistical anomalies</CardTitle>
            <CardDescription>Flagged anomalies from observed history</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {anomalies.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Observed</TableHead>
                    <TableHead>Baseline</TableHead>
                    <TableHead>Score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {anomalies.map((row) => (
                    <TableRow key={`${row.product_id}-${row.activity_date}`}>
                      <TableCell>{row.activity_date}</TableCell>
                      <TableCell className="font-mono text-xs">{row.product_id}</TableCell>
                      <TableCell className="tabular-nums">{row.observed}</TableCell>
                      <TableCell className="tabular-nums">{row.baseline}</TableCell>
                      <TableCell>{row.score ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-muted-foreground text-sm">No flagged anomalies are stored for the returned page.</p>
            )}
          </CardContent>
        </Card>
      </PageSection>
    </PageFrame>
  );
}

function MetricCard({
  label,
  value,
  footnote,
  tone = "neutral",
}: {
  label: string;
  value: string;
  footnote: string;
  tone?: StatusTone;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <StatusBadge tone={tone} className="text-xs font-normal">
          {footnote}
        </StatusBadge>
      </CardContent>
    </Card>
  );
}

function TimingCell({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="bg-muted/40 flex flex-col gap-0.5 rounded-md border px-2.5 py-2">
      <span className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">{label}</span>
      <span className="text-sm font-semibold leading-snug">{value}</span>
      <span className="text-muted-foreground text-[11px]">{detail}</span>
    </div>
  );
}

function CompareBar({
  label,
  badge,
  badgeTone,
  value,
  widthPct,
}: {
  label: string;
  badge: string;
  badgeTone: StatusTone;
  value: string;
  widthPct: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <StatusBadge tone={badgeTone}>{badge}</StatusBadge>
      </div>
      <span className="font-mono text-sm font-semibold tabular-nums">{value} WAPE</span>
      <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
        <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${widthPct}%` }} />
      </div>
    </div>
  );
}

function formatAlgorithm(value: string) {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes("hist_gradient") || normalized.includes("histgradient")) {
    return formatModelName("hist_gradient_boosting");
  }
  return formatModelName(value);
}

function formatProductLabel(value: string) {
  const label = value.replace(/^(prd_|fcst_)/i, "").replaceAll("_", " ");
  return label.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatStrategy(value: string) {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes("hist_gradient") || normalized === "hist_gradient_boosting") {
    return formatModelName("hist_gradient_boosting");
  }
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatProductId(value: string) {
  return value.replace(/^(prd_|fcst_)/i, "");
}

function formatInstant(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : formatUtc(value).replace(" UTC", "");
}

function formatFreshness(value: string) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Freshness unavailable";
  const ageMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (ageMinutes < 1) return "Generated less than 1 minute ago";
  if (ageMinutes < 60) return `Generated ${ageMinutes} minutes ago`;
  const hours = Math.floor(ageMinutes / 60);
  return `Generated ${hours} hour${hours === 1 ? "" : "s"} ago`;
}

function preferredProduct(rows: Forecast[]) {
  return (
    rows.find((row) => row.actual_quantity !== null && Number(row.actual_quantity) > 0)?.product_id ??
    rows.find((row) => Number(row.predicted_quantity) > 0)?.product_id ??
    null
  );
}