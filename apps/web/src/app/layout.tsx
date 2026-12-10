import type { Metadata } from "next";

import { DashboardShell } from "@/components/dashboard-shell";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "TITAN · Data Intelligence",
    template: "%s · TITAN",
  },
  description: "TITAN enterprise data intelligence and operations console",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full" suppressHydrationWarning>
      <body className="bg-background min-h-full">
        <ThemeProvider>
          <TooltipProvider>
            <DashboardShell>{children}</DashboardShell>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}