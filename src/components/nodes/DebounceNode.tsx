import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Filter } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const DebounceNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Debounce Filter"}
      subtitle={`${nodeData.debounceMs || 50} ms window`}
      category="logic"
      icon={<Filter size={14} />}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="in"
        className="!w-3 !h-3 !bg-apple-purple !border-2 !border-apple-bg transition-transform hover:scale-125"
      />

      <div className="space-y-2">
        <div className="flex justify-between items-center text-[10px] text-apple-muted">
          <span>Filter Delay</span>
          <span className="font-mono text-apple-purple font-semibold">{nodeData.debounceMs ?? 50} ms</span>
        </div>
        <input
          type="range"
          min="5"
          max="500"
          step="5"
          value={nodeData.debounceMs ?? 50}
          onChange={(e) => updateNodeData(id, { debounceMs: Number(e.target.value) })}
          className="w-full accent-apple-purple cursor-pointer h-1.5 bg-apple-borderStrong rounded-lg appearance-none"
        />
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="out"
        className="!w-3 !h-3 !bg-apple-purple !border-2 !border-apple-bg transition-transform hover:scale-125"
      />
    </BaseNode>
  );
};
