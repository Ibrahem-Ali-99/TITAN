"use client";

import type { ComponentProps } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatDuration } from "@/lib/utils";

const grid = "var(--border)";
const axis = "var(--muted-foreground)";
const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  fontSize: 12,
  color: "var(--foreground)",
};

function ChartSurface({
  tall = false,
  children,
  ...props
}: ComponentProps<"div"> & { tall?: boolean }) {
  return (
    <div
      className={
        tall
          ? "bg-card h-[280px] w-full rounded-lg border p-2 sm:h-[320px]"
          : "bg-card h-[220px] w-full rounded-lg border p-2"
      }
      {...props}
    >
      {children}
    </div>
  );
}

export function ActivityChart({
  points,
  compact = false,
}: {
  points: { label: string; persisted: number }[];
  compact?: boolean;
}) {
  const peak = points.reduce((max, point) => Math.max(max, point.persisted), 0);
  if (!points.length || peak === 0) {
    return (
      <div
        className="text-muted-foreground flex min-h-[8rem] flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-6 text-center text-sm"
        role="status"
      >
        <strong className="text-foreground font-medium">No persisted events in this window</strong>
        <span className="text-xs">The recent-event table remains available below.</span>
      </div>
    );
  }
  if (points.length === 1) {
    const point = points[0];
    return (
      <div
        className="flex min-h-[8rem] flex-col items-center justify-center gap-1 rounded-lg border p-6 text-center"
        role="img"
        aria-label="Single persisted event observation"
      >
        <strong className="text-2xl font-semibold tabular-nums">{point.persisted}</strong>
        <span className="text-muted-foreground text-sm">
          events at {point.label} · single bucket in this window
        </span>
      </div>
    );
  }
  return (
    <div>
      <div
        className={compact ? "h-[140px] w-full" : "h-[200px] w-full"}
        role="img"
        aria-label="Persisted events by minute"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="label" stroke={axis} fontSize={11} tickLine={false} />
            <YAxis stroke={axis} fontSize={11} allowDecimals={false} tickLine={false} width={32} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="persisted" name="Persisted events" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-muted-foreground mt-2 text-xs">{peak > 0 ? `${peak} peak` : "No observed events in this window"}</p>
    </div>
  );
}

export function CurrencyOrdersChart({
  points,
}: {
  points: { label: string; EUR: number; GBP: number; USD: number }[];
}) {
  return (
    <ChartSurface tall role="img" aria-label="Accepted order counts by currency over time">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="label" stroke={axis} fontSize={11} tickLine={false} minTickGap={24} />
          <YAxis stroke={axis} fontSize={11} allowDecimals={false} tickLine={false} width={36} />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value, name) => [`${value} orders`, `${name} accepted orders`]}
            labelFormatter={(label) => `Event time · ${label}`}
          />
          <Legend formatter={(value) => `${value} · orders`} />
          <Line type="monotone" dataKey="EUR" name="EUR" stroke="var(--chart-1)" strokeWidth={2.25} dot={false} />
          <Line type="monotone" dataKey="GBP" name="GBP" stroke="var(--chart-2)" strokeWidth={2.25} dot={false} />
          <Line type="monotone" dataKey="USD" name="USD" stroke="var(--chart-3)" strokeWidth={2.25} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartSurface>
  );
}

export function RevenueChart({
  points,
}: {
  points: { label: string; orders: number; revenue: string }[];
}) {
  return (
    <ChartSurface tall role="img" aria-label="Accepted orders over time for the selected currency">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="label" stroke={axis} fontSize={11} tickLine={false} minTickGap={24} />
          <YAxis stroke={axis} fontSize={11} allowDecimals={false} tickLine={false} width={36} />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value, _name, item) => {
              const payload = item.payload as { revenue?: string };
              return [`${value} orders · ${payload.revenue ?? ""}`, "Accepted orders"];
            }}
          />
          <Line type="monotone" dataKey="orders" name="Accepted orders" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartSurface>
  );
}

export function ProductChart({
  points,
}: {
  points: { product: string; quantity: number; revenue: string }[];
}) {
  return (
    <ChartSurface tall role="img" aria-label="Quantity sold by product for the selected currency">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 40 }}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="product" stroke={axis} fontSize={11} interval={0} angle={-25} textAnchor="end" height={60} />
          <YAxis stroke={axis} fontSize={11} allowDecimals={false} tickLine={false} width={36} />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value, _name, item) => {
              const payload = item.payload as { revenue?: string };
              return [`${value} units · ${payload.revenue ?? ""}`, "Quantity"];
            }}
          />
          <Bar dataKey="quantity" name="Quantity" fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartSurface>
  );
}

export function ProductPerformanceChart({ points }: { points: { product: string; quantity: number; revenue: string }[] }) {
  return (
    <ChartSurface tall role="img" aria-label="Horizontal product performance by quantity sold">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} layout="vertical" margin={{ top: 8, right: 18, left: 18, bottom: 8 }}>
          <CartesianGrid stroke={grid} horizontal={false} />
          <XAxis type="number" stroke={axis} fontSize={11} allowDecimals={false} tickLine={false} />
          <YAxis type="category" dataKey="product" stroke={axis} fontSize={11} tickLine={false} width={86} />
          <Tooltip contentStyle={tooltipStyle} formatter={(value, _name, item) => { const payload = item.payload as { revenue?: string }; return [`${value} units · ${payload.revenue ?? ""}`, "Quantity"]; }} />
          <Bar dataKey="quantity" name="Quantity" fill="var(--chart-2)" radius={[0, 3, 3, 0]} barSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </ChartSurface>
  );
}

export function MetricCompareChart({
  rows,
  candidateName = "Candidate",
}: {
  rows: { metric: string; baseline: number; candidate: number }[];
  candidateName?: string;
}) {
  return (
    <ChartSurface role="img" aria-label="Baseline and candidate error comparison">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="metric" stroke={axis} fontSize={12} tickLine={false} />
          <YAxis stroke={axis} fontSize={11} tickLine={false} width={48} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend />
          <Bar dataKey="baseline" name="Seasonal naive" fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
          <Bar dataKey="candidate" name={candidateName} fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartSurface>
  );
}

export function EvaluationChart({
  points,
}: {
  points: { date: string; actual: number | null; predicted: number }[];
}) {
  return (
    <ChartSurface tall role="img" aria-label="One-step evaluation, actual quantity versus predicted quantity">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="date" stroke={axis} fontSize={11} tickLine={false} minTickGap={16} />
          <YAxis stroke={axis} fontSize={11} tickLine={false} width={36} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend />
          <Line type="monotone" dataKey="actual" name="Actual" stroke="var(--chart-2)" strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
          <Line type="monotone" dataKey="predicted" name="Predicted" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </ChartSurface>
  );
}

export function RunDurationChart({ points }: { points: { label: string; job_name?: string; run_id?: number; duration_ms: number }[] }) {
  return (
    <ChartSurface role="img" aria-label="Observed pipeline run durations in milliseconds">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="label" stroke={axis} fontSize={11} tickLine={false} interval={0} angle={-18} textAnchor="end" height={42} />
          <YAxis stroke={axis} fontSize={11} tickLine={false} width={52} tickFormatter={(value) => formatDuration(Number(value))} />
          <Tooltip contentStyle={tooltipStyle} labelFormatter={(label, payload) => { const point = payload?.[0]?.payload as { job_name?: string; run_id?: number } | undefined; return point?.job_name ? `${point.job_name} · run ${point.run_id ?? "—"}` : String(label); }} formatter={(value) => { const numeric = Number(value); return [`${numeric} ms · ${formatDuration(numeric)}`, "Duration"]; }} />
          <Bar dataKey="duration_ms" name="Duration" fill="var(--chart-1)" radius={[3, 3, 0, 0]} maxBarSize={30} />
        </BarChart>
      </ResponsiveContainer>
    </ChartSurface>
  );
}
