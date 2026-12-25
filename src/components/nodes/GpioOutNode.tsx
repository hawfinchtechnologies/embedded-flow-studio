import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { LogOut } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const GpioOutNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const validationReport = useFlowStore((s) => s.validationReport);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const selectedPinDef = currentTarget?.pins.find((p) => p.number === nodeData.pin);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Digital Output"}
      subtitle={selectedPinDef ? `${selectedPinDef.name} (Pin ${selectedPinDef.number})` : "Unassigned"}
      category="io"
      icon={<LogOut size={14} />}
      warning={diag?.severity === "WARNING" ? diag.message : selectedPinDef?.warning}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="in"
        className="!w-3 !h-3 !bg-apple-blue !border-2 !border-apple-bg transition-transform hover:scale-125"
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Target Pin</label>
          <select
            value={nodeData.pin ?? ""}
            onChange={(e) => updateNodeData(id, { pin: Number(e.target.value) })}
            className={`w-full bg-apple-surface border rounded-lg px-2.5 py-1.5 text-xs text-apple-text focus:outline-none font-mono ${
              selectedPinDef?.isInputOnly
                ? "border-apple-red text-apple-red"
                : "border-white/10 focus:border-apple-blue"
            }`}
          >
            {currentTarget && currentTarget.pins.length > 0 ? (
              currentTarget.pins.map((p) => (
                <option key={p.number} value={p.number} className={p.isInputOnly ? "text-apple-red" : ""}>
                  {p.name} {p.isInputOnly ? "[INVALID: IN-ONLY]" : ""}
                </option>
              ))
            ) : (
              <option value={nodeData.pin ?? ""}>
                {nodeData.pin !== undefined
                  ? `GPIO${nodeData.pin} (Select Target Silicon)`
                  : "Select Target Silicon first"}
              </option>
            )}
          </select>
        </div>
      </div>
    </BaseNode>
  );
};
