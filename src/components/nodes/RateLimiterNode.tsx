import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Gauge } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const RateLimiterNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const mode = nodeData.mode ?? "rate";
  const minIntervalMs = nodeData.minIntervalMs ?? 500;
  const upperThreshold = nodeData.upperThreshold ?? 2.5;
  const lowerThreshold = nodeData.lowerThreshold ?? 1.8;

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Rate Limiter / Hysteresis"}
      subtitle={mode === "rate" ? `Throttled • ${minIntervalMs}ms` : `Hysteresis [${lowerThreshold} .. ${upperThreshold}]`}
      category="logic"
      icon={<Gauge size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="in"
        dataType="analog"
        label="in (analog signal)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="out"
        dataType="analog"
        label="out (throttled/state output)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Operating Mode</label>
          <div className="grid grid-cols-2 gap-1">
            {(["rate", "hysteresis"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => updateNodeData(id, { mode: m })}
                className={`py-1 text-[11px] font-medium rounded-lg border transition-colors ${
                  mode === m
                    ? "bg-apple-purple/15 border-apple-purple/50 text-apple-purple font-semibold"
                    : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
                }`}
              >
                {m === "rate" ? "Rate Limiter" : "Hysteresis"}
              </button>
            ))}
          </div>
        </div>

        {mode === "rate" ? (
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">
              Minimum Interval (Milliseconds)
            </label>
            <input
              type="number"
              step="50"
              min="10"
              value={minIntervalMs}
              onChange={(e) => updateNodeData(id, { minIntervalMs: parseInt(e.target.value, 10) || 100 })}
              className="studio-input w-full font-mono"
            />
            <div className="text-[9px] text-apple-muted mt-0.5">
              Suppresses rapid updates arriving faster than the minimum period.
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-medium text-apple-muted block mb-1">Upper Threshold</label>
                <input
                  type="number"
                  step="0.1"
                  value={upperThreshold}
                  onChange={(e) => updateNodeData(id, { upperThreshold: parseFloat(e.target.value) || 0 })}
                  className="studio-input w-full font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-medium text-apple-muted block mb-1">Lower Threshold</label>
                <input
                  type="number"
                  step="0.1"
                  value={lowerThreshold}
                  onChange={(e) => updateNodeData(id, { lowerThreshold: parseFloat(e.target.value) || 0 })}
                  className="studio-input w-full font-mono"
                />
              </div>
            </div>
            <div className="text-[9px] text-apple-muted">
              Deadband: Transitions HIGH above {upperThreshold}, LOW below {lowerThreshold}.
            </div>
          </div>
        )}

        <div className="pt-1.5 border-t border-apple-borderSubtle flex items-center justify-between text-[9px] text-apple-muted font-mono">
          <span>In: <span className="text-apple-amber">in</span> (num)</span>
          <span>Out: <span className="text-apple-amber">out</span> (num)</span>
        </div>
      </div>
    </BaseNode>
  );
};
