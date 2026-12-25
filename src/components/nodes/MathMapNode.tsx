import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { ArrowRightLeft } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const MathMapNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const inMin = nodeData.inMin ?? 0;
  const inMax = nodeData.inMax ?? 100;
  const outMin = nodeData.outMin ?? 0;
  const outMax = nodeData.outMax ?? 255;
  const clamp = nodeData.clamp ?? true;

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Math Scaler / Map"}
      subtitle={`[${inMin}, ${inMax}] → [${outMin}, ${outMax}]`}
      category="logic"
      icon={<ArrowRightLeft size={14} className="text-apple-purple" />}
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
        dataType="analog"
        label="out (float)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-0.5">In Min</label>
            <input
              type="number"
              value={inMin}
              onChange={(e) => updateNodeData(id, { inMin: parseFloat(e.target.value) || 0 })}
              className="studio-input w-full py-1 px-2 font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-0.5">In Max</label>
            <input
              type="number"
              value={inMax}
              onChange={(e) => updateNodeData(id, { inMax: parseFloat(e.target.value) || 0 })}
              className="studio-input w-full py-1 px-2 font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-0.5">Out Min</label>
            <input
              type="number"
              value={outMin}
              onChange={(e) => updateNodeData(id, { outMin: parseFloat(e.target.value) || 0 })}
              className="studio-input w-full py-1 px-2 font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-0.5">Out Max</label>
            <input
              type="number"
              value={outMax}
              onChange={(e) => updateNodeData(id, { outMax: parseFloat(e.target.value) || 0 })}
              className="studio-input w-full py-1 px-2 font-mono"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1.5 border-t border-apple-borderSubtle">
          <label className="text-[10px] text-apple-muted flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={clamp}
              onChange={(e) => updateNodeData(id, { clamp: e.target.checked })}
              className="accent-apple-purple w-3.5 h-3.5 cursor-pointer"
            />
            <span>Clamp Output Bounds</span>
          </label>
          <span className="text-[9px] font-mono text-apple-muted">
            {clamp ? "Constrained" : "Unclamped"}
          </span>
        </div>
      </div>
    </BaseNode>
  );
};
