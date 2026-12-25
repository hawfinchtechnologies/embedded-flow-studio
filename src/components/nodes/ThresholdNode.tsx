import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { GitCompare } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

const OPERATORS = [">", "<", ">=", "<=", "==", "!="] as const;

export const ThresholdNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const operator = (nodeData.operator as (typeof OPERATORS)[number]) ?? ">";
  const threshold = nodeData.threshold ?? 50;

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Threshold Comparator"}
      subtitle={`in ${operator} ${threshold}`}
      category="logic"
      icon={<GitCompare size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="in"
        dataType="analog"
        label="in (float)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="out"
        dataType="digital"
        label="out (bool HIGH/LOW)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">
            Condition Operator
          </label>
          <div className="grid grid-cols-6 gap-1">
            {OPERATORS.map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => updateNodeData(id, { operator: op })}
                className={`py-1 text-[11px] font-mono font-semibold rounded-md border transition-colors ${
                  operator === op
                    ? "bg-apple-purple/15 border-apple-purple/50 text-apple-purple"
                    : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">
            Threshold Value
          </label>
          <input
            type="number"
            value={threshold}
            onChange={(e) => updateNodeData(id, { threshold: parseFloat(e.target.value) || 0 })}
            className="studio-input w-full font-mono"
          />
        </div>

        <div className="pt-1.5 border-t border-apple-borderSubtle flex items-center justify-between text-[9px] text-apple-muted font-mono">
          <span>In: <span className="text-apple-amber">in</span> (num)</span>
          <span>Out: <span className="text-apple-blue">out</span> (bool)</span>
        </div>
      </div>
    </BaseNode>
  );
};
