import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { GitBranch } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

const GATE_TYPES = ["AND", "OR", "NAND", "NOR", "XOR"] as const;

export const LogicGateNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const gateType = (nodeData.gateType || "AND").toUpperCase();
  const inputCount = Math.min(Math.max(nodeData.inputCount ?? 2, 2), 4);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || `Logic Gate (${gateType})`}
      subtitle={`${inputCount}-Input ${gateType}`}
      category="logic"
      icon={<GitBranch size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      {Array.from({ length: inputCount }).map((_, idx) => {
        const topPct = 25 + (idx * 50) / (inputCount - 1);
        return (
          <TypedHandle
            key={`in_${idx}`}
            type="target"
            position={Position.Left}
            id={`in_${idx}`}
            dataType="digital"
            label={`in_${idx}`}
            style={{ top: `${topPct}%` }}
          />
        );
      })}
      <TypedHandle
        type="source"
        position={Position.Right}
        id="out"
        dataType="digital"
        label="out (boolean result)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Gate Function</label>
            <select
              value={gateType}
              onChange={(e) => updateNodeData(id, { gateType: e.target.value as "AND" | "OR" | "NAND" | "NOR" | "XOR" })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              {GATE_TYPES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Inputs (2-4)</label>
            <select
              value={inputCount}
              onChange={(e) => updateNodeData(id, { inputCount: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              <option value={2}>2 Inputs</option>
              <option value={3}>3 Inputs</option>
              <option value={4}>4 Inputs</option>
            </select>
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
