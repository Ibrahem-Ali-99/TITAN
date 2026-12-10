"use client";

import Link from "next/link";

export type ArchNode = {
  id: string;
  label: string;
  detail: string;
  state: string;
  tone: "ok" | "warn" | "neutral" | "info";
  href?: string;
};

const toneClass = { ok: "is-ok", warn: "is-warn", neutral: "is-neutral", info: "is-info" } as const;

export function ArchitectureMap({ nodes, publicationId }: { nodes: ArchNode[]; publicationId?: string | null }) {
  return (
    <section className="arch-map" aria-label="End-to-end data architecture">
      <div className="arch-map-rail" aria-hidden>
        {nodes.map((node, index) => (
          <span className="arch-map-dot" data-index={String(index + 1)} key={`dot-${node.id}`} />
        ))}
      </div>
      <div className="arch-map-grid">
        {nodes.map((node) => {
          const body = (
            <>
              <span className="arch-map-state">{node.state}</span>
              <b>{node.label}</b>
              <small>{node.detail}</small>
            </>
          );
          const className = `arch-map-node ${toneClass[node.tone]}`;
          return node.href ? (
            <Link key={node.id} href={node.href} className={className}>
              {body}
            </Link>
          ) : (
            <div key={node.id} className={className}>
              {body}
            </div>
          );
        })}
      </div>
      {publicationId ? (
        <footer className="arch-map-foot">
          <span>Active publication</span>
          <code title={publicationId}>{publicationId}</code>
        </footer>
      ) : null}
    </section>
  );
}