import type { Metadata } from "next";

import { Shell } from "@/components/shell";
import { TooltipProvider } from "@/components/ui/tooltip";

import "./globals.css";
import "./titan-foundation.css";
import "./titan-premium.css";
import "./titan-pages.css";

export const metadata: Metadata = {
  title: {
    default: "TITAN · Data Intelligence",
    template: "%s · TITAN",
  },
  description: "TITAN enterprise data intelligence and operations console",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <TooltipProvider>
          <Shell>{children}</Shell>
        </TooltipProvider>
      </body>
    </html>
  );
}
