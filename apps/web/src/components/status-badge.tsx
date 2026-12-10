"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type StatusTone = "ok" | "warn" | "bad" | "info" | "neutral";

const TONE_CLASS: Record<StatusTone, string> = {
  ok: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  warn: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  bad: "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300",
  info: "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300",
  neutral: "border-border bg-muted/60 text-muted-foreground",
};

export function statusToneFromState(value: string | null | undefined): StatusTone {
  const normalized = (value ?? "").trim().toLowerCase();
  if (!normalized) return "neutral";
  if (["ok", "healthy", "ready", "passed", "succeeded", "success", "accepted", "serving", "published", "validated"].includes(normalized)) {
    return "ok";
  }
  if (["warn", "warning", "quarantined", "review", "pending", "running", "conflict", "duplicate"].some((token) => normalized.includes(token))) {
    return "warn";
  }
  if (["fail", "failed", "error", "bad", "unhealthy", "rejected"].some((token) => normalized.includes(token))) {
    return "bad";
  }
  return "info";
}

/** Severity is independent of execution status (passed/failed). */
export function severityToneFromLevel(value: string | null | undefined): StatusTone {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized === "critical") return "bad";
  if (normalized === "major") return "warn";
  if (normalized === "informational" || normalized === "info") return "info";
  return "neutral";
}

export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn(TONE_CLASS[tone], className)}>
      {children}
    </Badge>
  );
}
