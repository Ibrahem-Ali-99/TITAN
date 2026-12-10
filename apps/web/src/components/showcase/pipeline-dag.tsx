"use client";

import { StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";

export type DagStage = {
  id: string;
  title: string;
  subtitle: string;
  state: string;
  variant: "done" | "running" | "pending" | "idle";
};

const variantStyles: Record<DagStage["variant"], string> = {
  done: "border-emerald-500/35 bg-emerald-500/5",
  running: "border-sky-500/40 bg-sky-500/5 shadow-sm ring-1 ring-sky-500/15",
  pending: "border-amber-500/35 bg-amber-500/5",
  idle: "border-border bg-muted/40",
};

const variantBadgeTone: Record<DagStage["variant"], "ok" | "info" | "warn" | "neutral"> = {
  done: "ok",
  running: "info",
  pending: "warn",
  idle: "neutral",
};

export function PipelineDag({ stages }: { stages: DagStage[] }) {
  return (
    <div
      className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="list"
      aria-label="Publication execution graph"
    >
      {stages.map((stage, index) => (
        <div key={stage.id} className="flex min-w-[11.5rem] shrink-0 items-stretch" role="listitem">
          {index > 0 ? (
            <span
              className="text-muted-foreground mx-1 hidden w-6 shrink-0 self-center text-center text-xs sm:inline"
              aria-hidden
            >
              →
            </span>
          ) : null}
          <article
            className={cn(
              "flex flex-1 flex-col gap-2 rounded-lg border p-3",
              variantStyles[stage.variant],
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-muted-foreground font-mono text-[10px] tracking-wide">
                {String(index + 1).padStart(2, "0")}
              </span>
              <StatusBadge tone={variantBadgeTone[stage.variant]} className="text-[10px]">
                {stage.state}
              </StatusBadge>
            </div>
            <div className="flex flex-col gap-0.5">
              <b className="text-sm font-medium leading-snug">{stage.title}</b>
              <small className="text-muted-foreground block text-xs leading-snug">{stage.subtitle}</small>
            </div>
          </article>
        </div>
      ))}
    </div>
  );
}