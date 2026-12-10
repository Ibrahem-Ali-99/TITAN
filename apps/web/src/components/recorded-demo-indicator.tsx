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
          warehousePublicationId: manifest.publication.warehouse_publication_id,
          methodology: manifest.methodology ?? null,
        });
      })
      .catch(() => {
        setMeta({
          recordedAt: showcaseNowIso(),
          warehousePublicationId: "unavailable",
          methodology: "Demo information could not be loaded in this build.",
        });
      });
  }, []);

  if (!SHOWCASE_MODE) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Badge variant="secondary" className="rounded-sm px-1.5 py-0 text-[10px] font-semibold uppercase">
            Demo workspace
          </Badge>
          <Info className="size-3.5 opacity-70" />
          <span className="sr-only">Demo workspace information</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 text-sm">
        <div className="flex flex-col gap-2">
          <p className="font-medium">About this demonstration</p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            This hosted console uses sample commerce data and recorded application responses. Live Kafka,
            Spark, and warehouse integrations are not connected here. Writes from the UI are preview-only.
          </p>
          <Separator />
          <dl className="grid gap-1.5 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Captured</dt>
              <dd className="font-mono text-right">{meta ? formatUtc(meta.recordedAt) : "Loading…"}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">Active warehouse publication</dt>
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
