"use client";

import type { ReactNode } from "react";

import { TitanAppSidebar } from "@/components/titan-app-sidebar";
import { TitanSiteHeader } from "@/components/titan-site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <TitanAppSidebar variant="inset" />
      <SidebarInset>
        <TitanSiteHeader />
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
        <Toaster richColors closeButton position="top-right" />
      </SidebarInset>
    </SidebarProvider>
  );
}
