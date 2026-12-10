"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { loadShowcaseManifest, SHOWCASE_MODE, showcaseNowIso } from "@/lib/showcase";
import { formatUtc } from "@/lib/utils";

type Meta = {
  recordedAt: string;
  seed: number;
  warehousePublicationId: string | null;
  methodology: string | null;
};

export function RecordedDemoIndicator() {
  const [meta, setMeta] = useState<Meta | null>(null);

  useEffect(() => {
    if (!SHOWCASE_MODE) return;
    void loadShowcaseManifest()
      .then((manifest) => {
        setMeta({
          recordedAt: manifest.recorded_at,
          seed: manifest.dataset.seed,
          warehousePublicationId: manifest.publication.warehouse_publication_id,
          methodology: manifest.methodology ?? null,
        });
      })
      .catch(() => {
        setMeta({
          recordedAt: showcaseNowIso(),
          seed: 0,
          warehousePublicationId: "unavailable",
          methodology: "Fixture manifest could not be loaded in this build.",
        });
      });
  }, []);

  if (!SHOWCASE_MODE) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Badge variant="secondary" className="rounded-sm px-1.5 py-0 text-[10px] font-semibold uppercase">
            Recorded demo
          </Badge>
          <span className="hidden text-xs sm:inline">Snapshot data</span>
          <Info className="size-3.5 opacity-70" />
          <span className="sr-only">Recorded demo information</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 text-sm">
        <div className="flex flex-col gap-2">
          <p className="font-medium">Recorded operations snapshot</p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Metrics and events come from captured API fixtures and a replay bundle. No live writes occur in this
            showcase.
          </p>
          <Separator />
          <dl className="grid gap-1.5 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Recorded</dt>
              <dd className="font-mono text-right">{meta ? formatUtc(meta.recordedAt) : "Loading…"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Dataset seed</dt>
              <dd className="font-mono">{meta?.seed ?? "—"}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">Warehouse publication</dt>
              <dd className="font-mono break-all text-[11px]">{meta?.warehousePublicationId ?? "—"}</dd>
            </div>
          </dl>
          {meta?.methodology ? (
            <p className="text-muted-foreground text-[11px] leading-relaxed">{meta.methodology}</p>
          ) : null}
          <Button variant="link" className="h-auto justify-start p-0 text-xs" asChild>
            <Link href="/evidence">Engineering evidence & reproduction</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}