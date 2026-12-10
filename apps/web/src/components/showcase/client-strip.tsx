import Link from "next/link";

const EXPLORE = [
  { href: "/streaming", label: "Play event stream", detail: "Recorded replay · 800 events" },
  { href: "/pipelines", label: "Trace publications", detail: "Spark → warehouse lineage" },
  { href: "/data-quality", label: "Quality gates", detail: "Blocking checks before serve" },
  { href: "/evidence", label: "Measured results", detail: "Repository benchmarks" },
] as const;

export function ClientStrip() {
  return (
    <section className="client-strip" aria-label="Start exploring TITAN">
      <div className="client-strip-copy">
        <span className="client-strip-eyebrow">15-second tour</span>
        <p>
          TITAN ingests commerce events once, builds a versioned lake and warehouse publication, and serves analytics only
          after quality gates and store reconciliation agree. Everything here is a <strong>recorded snapshot</strong>—interact
          without live infrastructure.
        </p>
      </div>
      <div className="client-strip-actions">
        {EXPLORE.map((item) => (
          <Link key={item.href} href={item.href} className="client-strip-card">
            <b>{item.label}</b>
            <span>{item.detail}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}