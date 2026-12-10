"use client";

export type DagStage = {
  id: string;
  title: string;
  subtitle: string;
  state: string;
  variant: "done" | "running" | "pending" | "idle";
};

const variantClass = {
  done: "dag-stage-done",
  running: "dag-stage-running",
  pending: "dag-stage-pending",
  idle: "dag-stage-idle",
} as const;

export function PipelineDag({ stages }: { stages: DagStage[] }) {
  return (
    <div className="pipeline-dag" role="list" aria-label="Publication execution graph">
      {stages.map((stage, index) => (
        <div key={stage.id} className="pipeline-dag-item" role="listitem">
          {index > 0 ? <span className="pipeline-dag-edge" aria-hidden /> : null}
          <article className={`pipeline-dag-stage ${variantClass[stage.variant]}`}>
            <span className="pipeline-dag-index">{String(index + 1).padStart(2, "0")}</span>
            <div className="pipeline-dag-copy">
              <b>{stage.title}</b>
              <small>{stage.subtitle}</small>
            </div>
            <em>{stage.state}</em>
          </article>
        </div>
      ))}
    </div>
  );
}