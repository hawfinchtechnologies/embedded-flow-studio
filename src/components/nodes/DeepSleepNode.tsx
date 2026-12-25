import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Moon, BatteryCharging } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

export const DeepSleepNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const validationReport = useFlowStore((s) => s.validationReport);
  const isLocked = useFlowStore((s) => s.isLocked);
  const editableFields = useFlowStore((s) => s.editableFields);
  const profile = getTargetProfile(selectedTargetId);
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const isEditable = (field: string) => !isLocked || editableFields.includes(field);

  const sleepSeconds = nodeData.sleepSeconds ?? 60;
  const sleepMode = nodeData.sleepMode ?? "deep";
  const wakePin = nodeData.wakePin;
  const wakeLevel = nodeData.wakeLevel ?? "LOW";
  const hasStaleEsp8266WakePin = profile.isEsp8266 && wakePin !== undefined;

  const wakePinOptions = profile.wakePins.map((num) => {
    const note =
      num === profile.defaultPins.deepSleepWake
        ? " (Recommended)"
        : profile.strappingPins.includes(num)
          ? " (Strap)"
          : "";
    return { num, label: `GPIO ${num}${note}` };
  });
  const wakeModeLabel =
    profile.sleepWakeApi === "gpio_wakeup"
      ? `GPIO Wakeup (0-${Math.max(...profile.wakePins)})`
      : "RTC External Wakeup (ext0)";

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Power Optimization"}
      subtitle={`${sleepMode === "deep" ? "Deep Sleep (~10µA)" : "Light Sleep (~1mA)"}`}
      category="power"
      icon={<Moon size={14} />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="trigger"
        className="!w-3 !h-3 !bg-apple-amber !border-2 !border-apple-bg transition-transform hover:scale-125"
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Sleep Mode</label>
          <div className="grid grid-cols-2 gap-1">
            {(["deep", "light"] as const).map((m) => (
              <button
                key={m}
                onClick={() => updateNodeData(id, { sleepMode: m })}
                className={`py-1 text-[11px] font-semibold rounded border transition-all ${
                  sleepMode === m
                    ? "bg-apple-amber/20 border-apple-amber/50 text-apple-amber"
                    : "bg-apple-surface border-white/5 text-apple-muted hover:border-white/15"
                }`}
              >
                {m === "deep" ? "Deep (10µA)" : "Light (1mA)"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex justify-between items-center text-[10px] text-apple-muted mb-1">
            <span>Timer Wakeup</span>
            <span className="font-mono text-apple-amber font-semibold">{sleepSeconds}s</span>
          </div>
          <input
            type="number"
            min="1"
            max="86400"
            value={sleepSeconds}
            onChange={(e) => updateNodeData(id, { sleepSeconds: Math.max(1, Number(e.target.value)) })}
            className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-apple-text focus:outline-none focus:border-apple-amber font-mono"
            placeholder="60 (seconds)"
          />
        </div>

        {profile.isEsp8266 ? (
          <div className="space-y-1.5">
            <div className="text-[10px] text-apple-blue bg-apple-blue/10 border border-apple-blue/30 rounded-lg px-2 py-1.5 leading-snug">
              Connect GPIO16 (D0) -&gt; RST for timer wake (max ~3.5h/cycle)
            </div>
            {hasStaleEsp8266WakePin && (
              <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-apple-amber/15 border border-apple-amber/40 text-apple-amber text-[10px]">
                <span>Wake pin {wakePin} unsupported on ESP8266.</span>
                <button
                  type="button"
                  disabled={!isEditable("wakePin")}
                  onClick={() => updateNodeData(id, { wakePin: undefined })}
                  className="px-1.5 py-0.5 rounded bg-apple-amber text-black font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50"
                >
                  Fix -&gt; Clear Wake Pin
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div>
              <label className="text-[10px] font-medium text-apple-muted block mb-1">{wakeModeLabel}</label>
              <select
                aria-label="External Wakeup Pin"
                value={wakePin ?? ""}
                onChange={(e) =>
                  updateNodeData(id, { wakePin: e.target.value !== "" ? Number(e.target.value) : undefined })
                }
                className="w-full bg-apple-surface border border-white/10 rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-amber font-mono"
              >
                <option value="">Timer Only (No GPIO Wake)</option>
                {wakePinOptions.map((p) => (
                  <option key={p.num} value={p.num}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {wakePin !== undefined && (
              <div>
                <label className="text-[10px] font-medium text-apple-muted block mb-1">Wake Trigger Level</label>
                <div className="grid grid-cols-2 gap-1">
                  {(["LOW", "HIGH"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => updateNodeData(id, { wakeLevel: lvl })}
                      className={`py-0.5 text-[10px] font-semibold rounded border transition-all ${
                        wakeLevel === lvl
                          ? "bg-apple-amber/20 border-apple-amber/50 text-apple-amber"
                          : "bg-apple-surface border-white/5 text-apple-muted"
                      }`}
                    >
                      {lvl} (Button {lvl === "LOW" ? "Press" : "Release"})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div className="text-[10px] text-apple-muted flex items-center gap-1 bg-white/[0.02] p-1.5 rounded border border-white/5">
          <BatteryCharging size={11} className="text-apple-amber flex-shrink-0" />
          <span>Extends 18650 battery life up to 3+ years</span>
        </div>
      </div>
    </BaseNode>
  );
};
