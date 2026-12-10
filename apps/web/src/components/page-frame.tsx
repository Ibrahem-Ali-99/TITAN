"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type PageFrameProps = {
  title: string;
  description?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  titleId?: string;
};

/** Shared shell content frame matching dashboard-01 spacing. */
export function PageFrame({ title, description, aside, children, className, titleId }: PageFrameProps) {
  const id = titleId ?? `${title.toLowerCase().replace(/\s+/g, "-")}-page-title`;
  return (
    <div className={cn("@container/main flex min-w-0 flex-1 flex-col gap-2", className)} role="region" aria-labelledby={id}>
      <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
        <div className="flex flex-col gap-3 px-4 sm:flex-row sm:items-start sm:justify-between lg:px-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight" id={id}>
              {title}
            </h1>
            {description ? <p className="text-muted-foreground max-w-3xl text-sm">{description}</p> : null}
          </div>
          {aside ? <div className="flex shrink-0 flex-wrap items-center gap-2">{aside}</div> : null}
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageSection({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("min-w-0 px-4 lg:px-6", className)}>{children}</div>;
}
