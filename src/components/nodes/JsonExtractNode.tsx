import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Braces } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const JsonExtractNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const jsonKey = nodeData.jsonKey ?? "speed";
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "JSON Extractor"}
      subtitle={jsonKey ? `Key: ${jsonKey}` : "Extract JSON Field"}
      category="logic"
      icon={<Braces size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="payload"
        dataType="string"
        label="payload (JSON str)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="value"
        dataType="analog"
        label="value (float)"
        style={{ top: "38%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="raw_str"
        dataType="string"
        label="raw_str (text)"
        style={{ top: "68%" }}
      />

      <div className="space-y-2">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">
            JSON Key / Path
          </label>
          <input
            type="text"
            value={jsonKey}
            onChange={(e) => updateNodeData(id, { jsonKey: e.target.value })}
            placeholder="e.g. speed or telemetry.temp"
            spellCheck={false}
            className="studio-input w-full font-mono"
          />
        </div>

        <div className="pt-1.5 border-t border-apple-borderSubtle space-y-1 text-[9px] text-apple-muted font-mono">
          <div className="flex items-center justify-between">
            <span>In: <span className="text-apple-green">payload</span> (JSON)</span>
            <span>Out: <span className="text-apple-amber">value</span> (float)</span>
          </div>
          <div className="flex items-center justify-end">
            <span>Out: <span className="text-apple-green">raw_str</span> (text)</span>
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
