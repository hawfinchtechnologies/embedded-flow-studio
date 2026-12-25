import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Calculator } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const CounterNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const maxCount = nodeData.maxCount ?? 100;
  const stepValue = nodeData.stepValue ?? 1;

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Pulse Counter"}
      subtitle={`0 .. ${maxCount} (step ${stepValue})`}
      category="logic"
      icon={<Calculator size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="step"
        dataType="digital"
        label="step (pulse increment)"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="reset"
        dataType="digital"
        label="reset (clear to 0)"
        style={{ top: "65%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="count"
        dataType="analog"
        label="count (current integer)"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="overflow"
        dataType="trigger"
        label="overflow (max pulse)"
        style={{ top: "65%" }}
      />

      <div className="space-y-2 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Max Count</label>
            <input
              type="number"
              min={1}
              value={maxCount}
              onChange={(e) => updateNodeData(id, { maxCount: Math.max(1, Number(e.target.value)) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Step Value</label>
            <input
              type="number"
              min={1}
              value={stepValue}
              onChange={(e) => updateNodeData(id, { stepValue: Math.max(1, Number(e.target.value)) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 items-center">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Emit Every N</label>
            <input
              type="number"
              min={1}
              value={nodeData.outputOnEvery ?? 1}
              onChange={(e) => updateNodeData(id, { outputOnEvery: Math.max(1, Number(e.target.value)) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
            />
          </div>
          <div className="pt-3">
            <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-apple-muted">
              <input
                type="checkbox"
                checked={nodeData.resetOnOverflow ?? true}
                onChange={(e) => updateNodeData(id, { resetOnOverflow: e.target.checked })}
                className="rounded border-apple-border text-apple-purple"
              />
              Roll Over
            </label>
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
