"use client";

import { useEffect, useState, type ReactNode } from "react";

import { PageFrame, PageSection } from "@/components/page-frame";
import { StatusBadge, statusToneFromState } from "@/components/status-badge";
import { CurrencyOrdersChart, ProductPerformanceChart } from "@/components/ui/charts";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CopyId } from "@/components/copy-id";
import { formatPublicationSummary, formatShortId } from "@/lib/presentation/format";
import { ApiError, getJson } from "@/lib/api";
import { refreshIntervalMs } from "@/lib/showcase";
import type { ProductsResponse, RevenueResponse, WarehouseStatus } from "@/lib/types";
import { formatAge, formatCount, formatMoney, formatUtc } from "@/lib/utils";

const CURRENCIES = ["EUR", "GBP", "USD"] as const;

export function WarehouseDashboard() {
  const [status, setStatus] = useState<WarehouseStatus | null>(null);
  const [series, setSeries] = useState<RevenueResponse[]>([]);
  const [products, setProducts] = useState<ProductsResponse | null>(null);
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>("EUR");
  const [grain, setGrain] = useState<"hour" | "day">("day");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await getJson<WarehouseStatus>("/api/v1/warehouse/status");
        if (cancelled) {
          return;
        }
        setStatus(next);
        setError(null);
        if (!next.ready) {
          setSeries([]);
          setProducts(null);
          return;
        }
        const limit = grain === "day" ? 60 : 168;
        const [nextSeries, nextProducts] = await Promise.all([
          Promise.all(
            CURRENCIES.map((code) =>
              getJson<RevenueResponse>(`/api/v1/analytics/revenue?grain=${grain}&currency=${code}&limit=${limit}`),
            ),
          ),
          getJson<ProductsResponse>(`/api/v1/analytics/products?currency=${currency}&limit=12`),
        ]);
        if (!cancelled) {
          setSeries(nextSeries);
          setProducts(nextProducts);
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof ApiError ? caught.message : "The API request failed.");
          setSeries([]);
          setProducts(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void load();
    const interval = refreshIntervalMs(15000);
    const timer = interval ? window.setInterval(() => void load(), interval) : null;
    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [currency, grain]);

  if (loading && !status) {
    return (
      <div className="@container/main flex flex-1 flex-col gap-4 py-4 md:gap-6 md:py-6">
        <Skeleton className="mx-4 h-10 w-64 lg:mx-6" />
        <div className="grid gap-4 px-4 lg:px-6 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton className="h-28 rounded-xl" key={index} />
          ))}
        </div>
        <Skeleton className="mx-4 h-72 rounded-xl lg:mx-6" />
      </div>
    );
  }

  if (!status) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <Alert variant="destructive">
          <AlertTitle>Warehouse unavailable</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const merged = new Map<string, { label: string; EUR: number; GBP: number; USD: number }>();
  for (const response of series) {
    for (const point of response.points) {
      const label =
        grain === "day" ? formatUtc(point.window_start).slice(0, 10) : formatUtc(point.window_start).slice(5, 16);
      const row = merged.get(label) ?? { label, EUR: 0, GBP: 0, USD: 0 };
      if (point.currency === "EUR" || point.currency === "GBP" || point.currency === "USD") {
        row[point.currency] = point.order_count;
      }
      merged.set(label, row);
    }
  }
  const points = [...merged.values()].sort((left, right) => left.label.localeCompare(right.label));
  const productPoints =
    products?.products.map((product) => ({
      product: product.product_id.replace(/^(prd_|fcst_)/i, "").replace(/_/g, " "),
      quantity: product.quantity,
      revenue: formatMoney(product.revenue, product.currency),
    })) ?? [];

  return (
    <PageFrame
      title="Warehouse analytics"
      description="Currency-separated ClickHouse serving — publication-bound, never blended across FX"
      aside={
        <StatusBadge tone={status.ready ? "ok" : "bad"}>{status.ready ? "Validated" : "Not ready"}</StatusBadge>
      }
    >
      {error ? (
        <PageSection>
          <Alert>
            <AlertTitle>Refresh delayed</AlertTitle>
            <AlertDescription>The latest refresh failed. {error}</AlertDescription>
          </Alert>
        </PageSection>
      ) : null}

      {!status.ready ? (
        <PageSection>
          <Card>
            <CardHeader>
              <CardTitle>No serving snapshot</CardTitle>
              <CardDescription>{status.reason ?? "The warehouse is not ready."}</CardDescription>
            </CardHeader>
            <CardFooter className="text-muted-foreground text-sm">
              Staging rows are not shown as current.
            </CardFooter>
          </Card>
        </PageSection>
      ) : (
        <>
          <PageSection>
            <Card>
              <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardDescription>Active publication</CardDescription>
                  <CardTitle className="text-base font-medium leading-snug">
                    {formatPublicationSummary(status.warehouse_publication_id, {
                      recordedAt: status.published_at,
                      kind: "warehouse",
                    })}
                  </CardTitle>
                </div>
                <div className="flex flex-wrap gap-4">
                  <div className="space-y-1.5">
                    <p className="text-muted-foreground text-xs font-medium">Time grain</p>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={grain}
                      onValueChange={(value) => {
                        if (value === "day" || value === "hour") setGrain(value);
                      }}
                    >
                      <ToggleGroupItem value="day" aria-label="Day grain">
                        Day
                      </ToggleGroupItem>
                      <ToggleGroupItem value="hour" aria-label="Hour grain">
                        Hour
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-muted-foreground text-xs font-medium">Currency</p>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={currency}
                      onValueChange={(value) => {
                        if (value === "EUR" || value === "GBP" || value === "USD") setCurrency(value);
                      }}
                    >
                      {CURRENCIES.map((code) => (
                        <ToggleGroupItem key={code} value={code} aria-label={`${code} currency`}>
                          {code}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                </div>
              </CardHeader>
            </Card>
          </PageSection>

          <PageSection>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Orders" value={formatCount(status.order_count)} hint="accepted" />
              <MetricCard label="Items" value={formatCount(status.item_count)} hint="lines" />
              <MetricCard label="Payments" value={formatCount(status.payment_count)} hint="accepted" />
              <MetricCard label="Freshness" value={formatAge(status.freshness_seconds)} hint="published snapshot" />
            </div>
          </PageSection>

          <PageSection>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Order activity by event time</CardTitle>
                  <CardDescription>
                    Observed event-time buckets · UTC · missing intervals are not interpolated.
                  </CardDescription>
                  <CardAction>
                    <StatusBadge tone="info">{grain === "day" ? "Daily buckets" : "Hourly buckets"}</StatusBadge>
                  </CardAction>
                </CardHeader>
                <div className="px-6 pb-6">
                  {points.length === 0 ? (
                    <p className="text-muted-foreground py-8 text-center text-sm">No order rows for this grain.</p>
                  ) : (
                    <CurrencyOrdersChart points={points} />
                  )}
                </div>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Product performance</CardTitle>
                  <CardDescription>Quantity and revenue · {currency} only</CardDescription>
                  <CardAction>
                    <StatusBadge tone="info">{productPoints.length} products</StatusBadge>
                  </CardAction>
                </CardHeader>
                <div className="px-6 pb-6">
                  {productPoints.length === 0 ? (
                    <p className="text-muted-foreground py-8 text-center text-sm">No product lines for this currency.</p>
                  ) : (
                    <ProductPerformanceChart points={productPoints} />
                  )}
                </div>
              </Card>
            </div>
          </PageSection>

          <PageSection>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Revenue by currency</CardTitle>
                  <CardDescription>Accepted snapshot totals; currencies remain separate</CardDescription>
                </CardHeader>
                <div className="space-y-3 px-6 pb-6">
                  {CURRENCIES.map((code) => (
                    <div
                      className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3"
                      key={code}
                    >
                      <span className="font-mono text-sm font-medium">{code}</span>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">{formatMoney(status.accepted_revenue[code], code)}</p>
                        <p className="text-muted-foreground text-xs">Accepted revenue · no FX conversion</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Active snapshot</CardTitle>
                  <CardDescription>Current ClickHouse serving pointer</CardDescription>
                </CardHeader>
                <dl className="space-y-3 px-6 pb-6 text-sm">
                  <MetaRow label="Publication" value={<CopyId value={status.warehouse_publication_id} />} />
                  <MetaRow label="Silver source" value={<CopyId value={status.silver_publication_id} />} />
                  <MetaRow label="Status" value={status.ready ? "Ready" : "Not ready"} />
                  <MetaRow label="Query source" value="ClickHouse serving views" />
                  <MetaRow label="Freshness" value={formatAge(status.freshness_seconds)} />
                </dl>
              </Card>
            </div>
          </PageSection>

          <PageSection>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card className="min-w-0">
                <CardHeader>
                  <CardTitle>Publication history</CardTitle>
                  <CardDescription>Recorded warehouse loads; the active publication remains explicit</CardDescription>
                </CardHeader>
                <div className="px-6 pb-6">
                  {status.recent_loads.length ? (
                    <div className="overflow-x-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Finished UTC</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Orders</TableHead>
                            <TableHead>Publication</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {status.recent_loads.slice(0, 8).map((load) => (
                            <TableRow key={load.load_id}>
                              <TableCell className="font-mono text-xs whitespace-nowrap">
                                {formatUtc(load.finished_at ?? load.started_at)}
                              </TableCell>
                              <TableCell>
                                <StatusBadge tone={statusToneFromState(load.status)}>{load.status}</StatusBadge>
                              </TableCell>
                              <TableCell>{formatCount(load.order_count)}</TableCell>
                              <TableCell className="font-mono text-xs" title={load.warehouse_publication_id}>
                                {formatShortId(load.warehouse_publication_id, 12)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <p className="text-muted-foreground py-6 text-center text-sm">No warehouse loads are recorded.</p>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Publication lineage</CardTitle>
                  <CardDescription>Copyable identifiers from the current response</CardDescription>
                </CardHeader>
                <div className="px-6 pb-6">
                  <Accordion type="single" collapsible defaultValue="lineage">
                    <AccordionItem value="lineage">
                      <AccordionTrigger>Silver → warehouse → ClickHouse</AccordionTrigger>
                      <AccordionContent>
                        <ol className="space-y-4 text-sm">
                          <li>
                            <p className="text-muted-foreground text-xs">Silver</p>
                            <CopyId value={status.silver_publication_id} />
                          </li>
                          <li>
                            <p className="text-muted-foreground text-xs">Warehouse</p>
                            <CopyId value={status.warehouse_publication_id} />
                          </li>
                          <li>
                            <p className="text-muted-foreground text-xs">ClickHouse</p>
                            <CopyId value={status.clickhouse_publication_id} />
                          </li>
                        </ol>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>
              </Card>
            </div>
          </PageSection>
        </>
      )}

      <PageSection>
        <p className="text-muted-foreground text-xs">
          ClickHouse publication · EUR, GBP and USD are never combined. Published {formatUtc(status.published_at)} UTC.
        </p>
      </PageSection>
    </PageFrame>
  );
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl font-semibold tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardFooter className="text-muted-foreground text-xs">{hint}</CardFooter>
    </Card>
  );
}

function MetaRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium sm:text-right">{value}</dd>
    </div>
  );
}