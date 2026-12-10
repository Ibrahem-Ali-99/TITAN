"use client";

import Link from "next/link";

import { loadShowcaseManifest, SHOWCASE_MODE, showcaseNowIso } from "@/lib/showcase";

import { useEffect, useState } from "react";

export function ShowcaseBanner() {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!SHOWCASE_MODE) return;
    void loadShowcaseManifest()
      .then((manifest) => {
        const when = manifest.recorded_at.slice(0, 19).replace("T", " ");
        setLabel(
          `Static showcase · recorded ${when} UTC · seed ${manifest.dataset.seed} · synthetic commerce data · simulated writes`,
        );
      })
      .catch(() => {
        setLabel(`Static showcase · snapshot ${showcaseNowIso().slice(0, 19)} · simulated writes`);
      });
  }, []);

  if (!SHOWCASE_MODE || !label) {
    return null;
  }

  return (
    <div className="showcase-banner" role="status">
      <span>{label}</span>
      <Link href="/evidence">Engineering evidence</Link>
    </div>
  );
}