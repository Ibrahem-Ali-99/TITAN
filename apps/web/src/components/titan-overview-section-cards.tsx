"use client";

import { StatusBadge } from "@/components/status-badge";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCount } from "@/lib/utils";

type Props = {
  orderCount: number | null | undefined;
  acceptedPayments: number | null | undefined;
  persistedEvents: number | null | undefined;
  quarantinedRecords: number | null | undefined;
  warehouseReady: boolean;
  qualityStatus: string | null;
};

export function TitanOverviewSectionCards({
  orderCount,
  acceptedPayments,
  persistedEvents,
  quarantinedRecords,
  warehouseReady,
  qualityStatus,
}: Props) {
  return (
    <div className="grid grid-cols-2 gap-3 px-4 *:data-[slot=card]:shadow-xs sm:gap-4 lg:grid-cols-4 lg:px-6">
      <Card className="@container/card h-full gap-3 py-4">
        <CardHeader className="gap-1.5 px-4">
          <CardDescription>Published orders</CardDescription>
          <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">{formatCount(orderCount)}</CardTitle>
          <CardAction>
            <StatusBadge tone={warehouseReady ? "ok" : "warn"}>{warehouseReady ? "Serving" : "Pending"}</StatusBadge>
          </CardAction>
        </CardHeader>
        <CardFooter className="text-muted-foreground px-4 text-xs">Warehouse publication after quality gate</CardFooter>
      </Card>
      <Card className="@container/card h-full gap-3 py-4">
        <CardHeader className="gap-1.5 px-4">
          <CardDescription>Payments accepted</CardDescription>
          <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">{formatCount(acceptedPayments)}</CardTitle>
          <CardAction>
            <StatusBadge tone="info">Ingestion</StatusBadge>
          </CardAction>
        </CardHeader>
        <CardFooter className="text-muted-foreground px-4 text-xs">Idempotent dispositions (not published orders)</CardFooter>
      </Card>
      <Card className="@container/card h-full gap-3 py-4">
        <CardHeader className="gap-1.5 px-4">
          <CardDescription>Persisted events</CardDescription>
          <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">{formatCount(persistedEvents)}</CardTitle>
          <CardAction>
            <StatusBadge tone="info">Event store</StatusBadge>
          </CardAction>
        </CardHeader>
        <CardFooter className="text-muted-foreground px-4 text-xs">Durable rows for replay and analytics</CardFooter>
      </Card>
      <Card className="@container/card h-full gap-3 py-4">
        <CardHeader className="gap-1.5 px-4">
          <CardDescription>Quality gate</CardDescription>
          <CardTitle className="text-xl font-semibold tabular-nums sm:text-2xl">
            {qualityStatus === "passed" ? "Passed" : (qualityStatus ?? "N/A")}
          </CardTitle>
          <CardAction>
            <StatusBadge tone={quarantinedRecords ? "warn" : "ok"}>{formatCount(quarantinedRecords)} quarantined</StatusBadge>
          </CardAction>
        </CardHeader>
        <CardFooter className="text-muted-foreground px-4 text-xs">Blocking checks before ClickHouse serve</CardFooter>
      </Card>
    </div>
  );
}
