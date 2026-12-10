"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, type LucideIcon } from "lucide-react";

import { NAV_ITEMS } from "@/lib/navigation";
import { SHOWCASE_MODE } from "@/lib/showcase";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const NAV_GROUPS: { label: string; hrefs: string[] }[] = [
  { label: "Workspace", hrefs: ["/", "/streaming", "/data-sources"] },
  { label: "Data Platform", hrefs: ["/pipelines", "/warehouse", "/data-quality"] },
  { label: "Intelligence", hrefs: ["/monitoring", "/ml", "/evidence"] },
];

function normalizePath(path: string): string {
  if (!path || path === "/") return "/";
  const trimmed = path.replace(/\/$/, "");
  return trimmed || "/";
}

function displayLabel(label: string): string {
  return label === "ML & Predictions" ? "Machine Learning" : label;
}

export function TitanAppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const path = normalizePath(pathname);

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <nav aria-label="Platform" className="flex h-full w-full flex-col">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:p-1.5!">
                <Link href="/">
                  <span className="bg-sidebar-primary text-sidebar-primary-foreground flex size-8 items-center justify-center rounded-md text-xs font-bold tracking-wide">
                    TI
                  </span>
                  <span className="text-base font-semibold tracking-wide">TITAN</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          {NAV_GROUPS.map((group) => (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.hrefs.map((href) => {
                    const item = NAV_ITEMS.find((entry) => entry.href === href);
                    if (!item) return null;
                    const active = path === normalizePath(item.href);
                    const Icon = item.icon as LucideIcon;
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton asChild isActive={active} tooltip={displayLabel(item.label)}>
                          <Link href={item.href} prefetch={false}>
                            <Icon />
                            <span>{displayLabel(item.label)}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton className="h-auto items-start py-2">
                <Activity />
                <span className="flex flex-col gap-0.5 text-left text-xs leading-snug">
                  <span className="font-medium">{SHOWCASE_MODE ? "Demo workspace" : "Live mode"}</span>
                  <span className="text-muted-foreground font-normal">
                    {SHOWCASE_MODE ? "Sample data · recorded responses" : "Connected to operational API"}
                  </span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </nav>
    </Sidebar>
  );
}
