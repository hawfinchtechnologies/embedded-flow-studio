import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Clock } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

const PRESET_INTERVALS = [
  { label: "100ms", ms: 100 },
  { label: "500ms", ms: 500 },
  { label: "1s", ms: 1000 },
  { label: "5s", ms: 5000 },
] as const;

export const IntervalTimerNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const intervalMs = nodeData.intervalMs ?? 1000;
  const oneShot = nodeData.oneShot ?? false;
  const startOnBoot = nodeData.startOnBoot ?? true;

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Interval Timer"}
      subtitle={`${intervalMs}ms • ${oneShot ? "One-Shot" : "Periodic"}`}
      category="logic"
      icon={<Clock size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="enable"
        dataType="digital"
        label="enable (HIGH: run, LOW: stop)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="trigger"
        dataType="trigger"
        label="trigger (timer fired pulse)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Interval Presets</label>
          <div className="grid grid-cols-4 gap-1">
            {PRESET_INTERVALS.map((p) => (
              <button
                key={p.ms}
                type="button"
                onClick={() => updateNodeData(id, { intervalMs: p.ms })}
                className={`py-1 text-[11px] font-mono font-semibold rounded-lg border transition-colors ${
                  intervalMs === p.ms
                    ? "bg-apple-purple/15 border-apple-purple/50 text-apple-purple"
                    : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Period (Milliseconds)</label>
          <input
            type="number"
            step="50"
            min="1"
            value={intervalMs}
            onChange={(e) => updateNodeData(id, { intervalMs: parseInt(e.target.value, 10) || 0 })}
            className="studio-input w-full font-mono"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => updateNodeData(id, { oneShot: !oneShot })}
            className={`py-1.5 px-2 text-[10px] font-semibold rounded-lg border text-center transition-colors ${
              oneShot
                ? "bg-apple-amber/15 border-apple-amber/50 text-apple-amber"
                : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
            }`}
          >
            {oneShot ? "Mode: One-Shot" : "Mode: Periodic"}
          </button>

          <button
            type="button"
            onClick={() => updateNodeData(id, { startOnBoot: !startOnBoot })}
            className={`py-1.5 px-2 text-[10px] font-semibold rounded-lg border text-center transition-colors ${
              startOnBoot
                ? "bg-apple-green/15 border-apple-green/50 text-apple-green"
                : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
            }`}
          >
            {startOnBoot ? "Autostart: ON" : "Autostart: OFF"}
          </button>
        </div>

        <div className="pt-1.5 border-t border-apple-borderSubtle flex items-center justify-between text-[9px] text-apple-muted font-mono">
          <span>In: <span className="text-apple-blue">enable</span> (opt)</span>
          <span>Out: <span className="text-apple-purple">trigger</span> (pulse)</span>
        </div>
      </div>
    </BaseNode>
  );
};
