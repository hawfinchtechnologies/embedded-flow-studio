import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { SlidersHorizontal } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const LatchNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const autoReset = nodeData.autoResetMs ?? 0;

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "SR Latch / Monostable"}
      subtitle={autoReset > 0 ? `Pulse Stretch (${autoReset}ms)` : "Bistable Flip-Flop"}
      category="logic"
      icon={<SlidersHorizontal size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="set"
        dataType="digital"
        label="set (HIGH -> 1)"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="reset"
        dataType="digital"
        label="reset (HIGH -> 0)"
        style={{ top: "65%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="out"
        dataType="digital"
        label="out (Q state)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2 text-xs">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">
            Auto-Reset Timeout (ms, 0 = infinite latch)
          </label>
          <input
            type="number"
            min={0}
            step={50}
            value={autoReset}
            onChange={(e) => updateNodeData(id, { autoResetMs: Math.max(0, Number(e.target.value)) })}
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
          />
        </div>

        <div className="flex items-center justify-between pt-1 text-[11px] text-apple-muted">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={nodeData.initialState ?? false}
              onChange={(e) => updateNodeData(id, { initialState: e.target.checked })}
              className="rounded border-apple-border text-apple-purple"
            />
            Initial HIGH
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={nodeData.invertOutput ?? false}
              onChange={(e) => updateNodeData(id, { invertOutput: e.target.checked })}
              className="rounded border-apple-border text-apple-purple"
            />
            Invert Output (!Q)
          </label>
        </div>
      </div>
    </BaseNode>
  );
};
