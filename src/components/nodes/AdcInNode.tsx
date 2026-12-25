import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Activity } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

const ATTENUATIONS = [
  { value: "11db", label: "11 dB (0 ~ 3.3V)" },
  { value: "6db", label: "6 dB (0 ~ 2.2V)" },
  { value: "2.5db", label: "2.5 dB (0 ~ 1.5V)" },
  { value: "0db", label: "0 dB (0 ~ 1.1V)" },
] as const;

const SAMPLE_COUNTS = [1, 4, 8, 16, 32, 64] as const;

export const AdcInNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const nodes = useFlowStore((s) => s.nodes);
  const validationReport = useFlowStore((s) => s.validationReport);
  const isLocked = useFlowStore((s) => s.isLocked);
  const editableFields = useFlowStore((s) => s.editableFields);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const isEditable = (field: string) => !isLocked || editableFields.includes(field);
  const selectedPin = nodeData.adcPin ?? nodeData.pin ?? profile.defaultPins.adc;
  const selectedPinDef = currentTarget?.pins.find((p) => p.number === selectedPin);
  const staleEsp8266Pin =
    nodeData.pin !== undefined && nodeData.pin !== 17 ? nodeData.pin : selectedPin;
  const isStaleEsp8266Pin =
    profile.isEsp8266 &&
    (selectedPin !== 17 || (nodeData.pin !== undefined && nodeData.pin !== 17));

  const hasWifi = nodes.some((n) => n.type === "wifi");
  const isAdc2 =
    profile.adc2Pins.includes(selectedPin) ||
    Boolean(selectedPinDef?.capabilities.some((c) => c.startsWith("ADC2")));
  const wifiConflict = profile.adc2Pins.length > 0 && hasWifi && isAdc2;

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Analog Input (ADC)"}
      subtitle={
        isStaleEsp8266Pin
          ? `Pin ${staleEsp8266Pin} (invalid on ESP8266)`
          : selectedPinDef
            ? `${selectedPinDef.name} (Pin ${selectedPinDef.number})`
            : `GPIO ${selectedPin}`
      }
      category="io"
      icon={<Activity size={14} className="text-apple-blue" />}
      warning={
        diag?.severity === "WARNING"
          ? diag.message
          : wifiConflict
          ? `Pin ${selectedPin} belongs to ADC2 on ${profile.displayName} (shared with Wi-Fi).`
          : undefined
      }
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="trigger"
        dataType="trigger"
        label="trigger (optional pulse)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="voltage"
        dataType="analog"
        label="voltage (0.0V - Vref)"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="raw"
        dataType="analog"
        label={`raw (0 - ${profile.adcMaxRaw})`}
        style={{ top: "65%" }}
      />

      <div className="space-y-2.5">
        {isStaleEsp8266Pin && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-apple-amber/15 border border-apple-amber/40 text-apple-amber text-[10px]">
            <span>Pin {staleEsp8266Pin} unsupported for ADC on ESP8266.</span>
            <button
              type="button"
              disabled={!isEditable("adcPin") && !isEditable("pin")}
              onClick={() => updateNodeData(id, { pin: 17, adcPin: 17 })}
              className="px-1.5 py-0.5 rounded bg-apple-amber text-black font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50"
            >
              Fix -&gt; A0 (17)
            </button>
          </div>
        )}
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Target ADC Pin</label>
          <select
            value={selectedPin}
            onChange={(e) => {
              const val = Number(e.target.value);
              updateNodeData(id, { pin: val, adcPin: val });
            }}
            className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-apple-text focus:outline-none focus:border-apple-blue font-mono"
          >
            {currentTarget?.pins.map((p) => {
              const isAdc = p.capabilities.some((c) => c.startsWith("ADC"));
              return (
                <option key={p.number} value={p.number}>
                  {p.name} {isAdc ? "[ADC]" : ""} {p.isInputOnly ? "[IN-ONLY]" : ""}
                </option>
              );
            })}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">
              {profile.isEsp8266 ? "ADC Resolution" : "Attenuation"}
            </label>
            {profile.isEsp8266 ? (
              <div className="w-full bg-apple-surface border border-white/10 rounded-lg px-2 py-1.5 text-[11px] text-apple-blue font-mono whitespace-nowrap">
                10-bit SAR (0-1023)
              </div>
            ) : (
              <select
                value={nodeData.attenuation ?? "11db"}
                onChange={(e) => updateNodeData(id, { attenuation: e.target.value as FlowNodeData["attenuation"] })}
                className="w-full bg-apple-surface border border-white/10 rounded-lg px-2 py-1.5 text-xs text-apple-text focus:outline-none focus:border-apple-blue font-mono"
              >
                {ATTENUATIONS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Oversampling</label>
            <select
              value={nodeData.samplesAvg ?? 8}
              onChange={(e) => updateNodeData(id, { samplesAvg: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-white/10 rounded-lg px-2 py-1.5 text-xs text-apple-text focus:outline-none focus:border-apple-blue font-mono"
            >
              {SAMPLE_COUNTS.map((s) => (
                <option key={s} value={s}>
                  {s} sample{s > 1 ? "s" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Vref (Volts)</label>
            <input
              type="number"
              step="0.05"
              min="0.1"
              max="5.0"
              value={nodeData.voltageRef ?? 3.3}
              onChange={(e) => updateNodeData(id, { voltageRef: parseFloat(e.target.value) || 3.3 })}
              className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-apple-text font-mono focus:outline-none focus:border-apple-blue"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Poll Interval</label>
            <input
              type="number"
              step="50"
              min="10"
              value={nodeData.intervalMs ?? 500}
              onChange={(e) => updateNodeData(id, { intervalMs: parseInt(e.target.value, 10) || 500 })}
              className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-apple-text font-mono focus:outline-none focus:border-apple-blue"
              placeholder="ms"
            />
          </div>
        </div>

        <div className="pt-1.5 border-t border-white/5 flex items-center justify-between text-[9px] text-apple-muted font-mono">
          <span>In: <span className="text-[#BF5AF2]">trig</span> (opt)</span>
          <span>Out: <span className="text-[#FF9F0A]">volt</span>, <span className="text-[#FF9F0A]">raw</span></span>
        </div>
      </div>
    </BaseNode>
  );
};
