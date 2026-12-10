"use client";

import "@/components/showcase/pipeline-flow-theme.css";

import Link from "next/link";
import { formatPublicationSummary } from "@/lib/presentation/format";
import type { ArchNode } from "@/components/showcase/architecture-map";

const toneClass = { ok: "is-ok", warn: "is-warn", neutral: "is-neutral", info: "is-info" } as const;

const DEFAULT_TIERS: { label: string; ids: string[] }[] = [
  { label: "Transport & evidence", ids: ["kafka", "pg"] },
  { label: "Lake & curation", ids: ["minio", "bronze", "silver"] },
  { label: "Serving", ids: ["ch", "dbt"] },
];

export function PipelineFlow({
  nodes,
  publicationId,
  recordedAt,
  tiers = DEFAULT_TIERS,
}: {
  nodes: ArchNode[];
  publicationId?: string | null;
  recordedAt?: string | null;
  tiers?: { label: string; ids: string[] }[];
}) {
  const readyCount = nodes.filter((node) => node.tone === "ok" || node.tone === "info").length;
  const progress = nodes.length ? (readyCount / nodes.length) * 100 : 0;
  const byId = Object.fromEntries(nodes.map((node) => [node.id, node]));

  return (
    <section className="pipeline-flow" aria-label="End-to-end commerce data pipeline">
      <div className="pipeline-flow__progress" aria-hidden>
        <div className="pipeline-flow__track">
          <i style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="pipeline-flow__lanes">
        {tiers.map((tier) => (
          <div className="pipeline-flow__lane" key={tier.label}>
            <span className="pipeline-flow__lane-label">{tier.label}</span>
            <div className="pipeline-flow__lane-row">
              {tier.ids.map((id, index) => {
                const node = byId[id];
                if (!node) return null;
                return (
                  <PipelineNode key={node.id} node={node} showConnector={index < tier.ids.length - 1} />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <footer className="pipeline-flow__foot">
        {formatPublicationSummary(publicationId, { recordedAt, kind: "warehouse" })}
      </footer>
    </section>
  );
}

function PipelineNode({ node, showConnector }: { node: ArchNode; showConnector: boolean }) {
  const body = (
    <>
      <span className="pipeline-flow__state">{node.state}</span>
      <b>{node.label}</b>
      <small>{node.detail}</small>
    </>
  );
  const className = `pipeline-flow__node ${toneClass[node.tone]}`;
  return (
    <>
      {node.href ? (
        <Link href={node.href} className={className}>
          {body}
        </Link>
      ) : (
        <div className={className}>{body}</div>
      )}
      {showConnector ? <span className="pipeline-flow__connector" aria-hidden /> : null}
    </>
  );
}