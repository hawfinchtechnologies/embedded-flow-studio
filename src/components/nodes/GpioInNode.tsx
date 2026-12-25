import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { LogIn } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

export const GpioInNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const validationReport = useFlowStore((s) => s.validationReport);
  const isLocked = useFlowStore((s) => s.isLocked);
  const editableFields = useFlowStore((s) => s.editableFields);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const isEditable = (field: string) => !isLocked || editableFields.includes(field);
  const pinNum = nodeData.pin;
  const selectedPinDef = currentTarget?.pins.find((p) => p.number === pinNum);

  const isEsp8266DownInvalid =
    profile.isEsp8266 && pinNum !== undefined && pinNum <= 15 && nodeData.pull === "down";
  const isEsp8266UpInvalid =
    profile.isEsp8266 && pinNum === 16 && nodeData.pull === "up";
  const stalePullFix: "up" | "down" | null = isEsp8266DownInvalid
    ? "up"
    : isEsp8266UpInvalid
      ? "down"
      : null;

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Digital Input"}
      subtitle={selectedPinDef ? `${selectedPinDef.name} (Pin ${selectedPinDef.number})` : "Unassigned"}
      category="io"
      icon={<LogIn size={14} />}
      warning={diag?.severity === "WARNING" ? diag.message : selectedPinDef?.warning}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <div className="space-y-2.5">
        {stalePullFix && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-apple-amber/15 border border-apple-amber/40 text-apple-amber text-[10px]">
            <span>
              Pull {String(nodeData.pull).toUpperCase()} invalid on GPIO{pinNum}.
            </span>
            <button
              type="button"
              disabled={!isEditable("pull")}
              onClick={() => updateNodeData(id, { pull: stalePullFix })}
              className="px-1.5 py-0.5 rounded bg-apple-amber text-black font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50"
            >
              Fix -&gt; {stalePullFix.toUpperCase()}
            </button>
          </div>
        )}

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Target Pin</label>
          <select
            value={nodeData.pin ?? ""}
            onChange={(e) => updateNodeData(id, { pin: Number(e.target.value) })}
            className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-apple-text focus:outline-none focus:border-apple-blue font-mono"
          >
            {currentTarget && currentTarget.pins.length > 0 ? (
              currentTarget.pins.map((p) => (
                <option key={p.number} value={p.number}>
                  {p.name} {p.isStrappingPin ? "[STRAP]" : ""} {p.isInputOnly ? "[IN-ONLY]" : ""}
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

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Internal Resistor</label>
          <div className="grid grid-cols-3 gap-1">
            {(["up", "down", "none"] as const).map((mode) => {
              const disabledOnEsp8266 =
                profile.isEsp8266 &&
                ((mode === "down" && pinNum !== undefined && pinNum <= 15) ||
                  (mode === "up" && pinNum === 16));
              const disableTitle =
                disabledOnEsp8266 && mode === "down"
                  ? "GPIO0-15 on ESP8266 do not support INPUT_PULLDOWN (only GPIO16 has INPUT_PULLDOWN_16)."
                  : disabledOnEsp8266 && mode === "up"
                    ? "GPIO16 (D0) on ESP8266 does not support INPUT_PULLUP."
                    : undefined;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={disabledOnEsp8266}
                  title={disableTitle}
                  onClick={() => updateNodeData(id, { pull: mode })}
                  className={`py-1 text-[11px] font-medium rounded border transition-all disabled:opacity-35 disabled:cursor-not-allowed ${
                    nodeData.pull === mode
                      ? "bg-apple-blue/20 border-apple-blue/50 text-apple-blue"
                      : "bg-apple-surface border-white/5 text-apple-muted hover:border-white/15"
                  }`}
                >
                  {mode.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="out"
        className="!w-3 !h-3 !bg-apple-blue !border-2 !border-apple-bg transition-transform hover:scale-125"
      />
    </BaseNode>
  );
};
