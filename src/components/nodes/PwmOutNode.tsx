import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { SlidersHorizontal } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

const FREQ_PRESETS = [
  { label: "50Hz (Servo)", val: 50 },
  { label: "1kHz (LED)", val: 1000 },
  { label: "5kHz (Motor)", val: 5000 },
  { label: "20kHz (Silent)", val: 20000 },
];

export const PwmOutNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const validationReport = useFlowStore((s) => s.validationReport);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const pin = nodeData.pin ?? profile.defaultPins.pwm;
  const selectedPinDef = currentTarget?.pins.find((p) => p.number === pin);
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const frequency = nodeData.frequency ?? (profile.isEsp8266 ? 1000 : 5000);
  const resolution = nodeData.resolution ?? (profile.isEsp8266 ? 10 : 8);
  const maxDuty = (1 << resolution) - 1;
  const ledcLabel = profile.ledcMaxChannels ? `LEDC (Max ${profile.ledcMaxChannels} ch)` : "Software PWM";
  const presets = profile.isEsp8266
    ? [
        { label: "200Hz (Soft)", val: 200 },
        { label: "1kHz (LED)", val: 1000 },
        { label: "5kHz (Motor)", val: 5000 },
        { label: "20kHz (Silent)", val: 20000 },
      ]
    : FREQ_PRESETS;

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "PWM Actuator"}
      subtitle={selectedPinDef ? `${selectedPinDef.name} (${frequency}Hz, ${resolution}-bit)` : `GPIO ${pin}`}
      category="io"
      icon={<SlidersHorizontal size={14} className="text-apple-amber" />}
      warning={diag?.severity === "WARNING" ? diag.message : selectedPinDef?.warning}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="duty"
        dataType="analog"
        label="duty (0-max)"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="enable"
        dataType="digital"
        label="enable (0/1)"
        style={{ top: "65%" }}
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">PWM Pin</label>
          <select
            value={pin}
            onChange={(e) => updateNodeData(id, { pin: Number(e.target.value) })}
            className={`studio-select w-full py-1 font-mono ${
              selectedPinDef?.isInputOnly ? "border-apple-red text-apple-red" : ""
            }`}
          >
            {currentTarget?.pins.map((p) => (
              <option key={p.number} value={p.number} className={p.isInputOnly ? "text-apple-red" : ""}>
                {p.name} (Pin {p.number}) {p.isInputOnly ? "[INVALID: IN-ONLY]" : ""}
              </option>
            )) || <option value={pin}>GPIO {pin}</option>}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">
              {profile.isEsp8266 ? "Freq (100-40000 Hz)" : "Freq (Hz)"}
            </label>
            <input
              type="number"
              min={profile.isEsp8266 ? 100 : 10}
              max={profile.isEsp8266 ? 40000 : 40000000}
              value={frequency}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10) || (profile.isEsp8266 ? 1000 : 5000);
                const nextFreq = profile.isEsp8266 ? Math.max(100, Math.min(40000, parsed)) : parsed;
                updateNodeData(id, { frequency: nextFreq });
              }}
              className="studio-input w-full py-1 px-2 font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Resolution</label>
            <select
              value={resolution}
              onChange={(e) => updateNodeData(id, { resolution: Number(e.target.value) })}
              className="studio-select w-full py-1 px-2 font-mono"
            >
              {[8, 10, 12, 14, 16].map((res) => (
                <option key={res} value={res}>
                  {res}-bit (0-{Math.pow(2, res) - 1})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Frequency Preset</label>
          <div className="grid grid-cols-2 gap-1">
            {presets.map((preset) => (
              <button
                key={preset.val}
                type="button"
                onClick={() => updateNodeData(id, { frequency: preset.val })}
                className={`px-1.5 py-0.5 text-[9px] font-mono rounded border transition-colors truncate text-left ${
                  frequency === preset.val
                    ? "bg-apple-amber/15 border-apple-amber/50 text-apple-amber font-semibold"
                    : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-1.5 border-t border-apple-borderSubtle flex items-center justify-between text-[9px] text-apple-muted font-mono">
          <span>
            In: <span className="text-apple-amber">duty</span> (0-{maxDuty}),{" "}
            <span className="text-apple-blue">enable</span>
          </span>
          <span className="text-apple-amber">{ledcLabel}</span>
        </div>
      </div>
    </BaseNode>
  );
};
