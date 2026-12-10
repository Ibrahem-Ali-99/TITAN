"use client";

import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCount } from "@/lib/utils";

export type ThroughputPoint = { label: string; persisted: number };

/** Compact KPI-style throughput metric for the overview grid. */
export function TitanOverviewThroughputMetric({ points }: { points: ThroughputPoint[] }) {
  const bucketCount = points.length;
  const latest = bucketCount ? points[bucketCount - 1] : null;
  const peak = bucketCount ? Math.max(...points.map((point) => point.persisted)) : null;

  return (
    <Card className="@container/card">
      <CardHeader className="gap-1 pb-2">
        <CardDescription>Event throughput</CardDescription>
        <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">
          {latest ? formatCount(latest.persisted) : "—"}
        </CardTitle>
      </CardHeader>
      <CardFooter className="text-muted-foreground pt-0 text-xs">
        {bucketCount > 1
          ? `Peak ${formatCount(peak)} across ${bucketCount} minute buckets (UTC)`
          : latest
            ? `Single observed bucket at ${latest.label} UTC`
            : "No minute buckets in this window"}
      </CardFooter>
    </Card>
  );
}
