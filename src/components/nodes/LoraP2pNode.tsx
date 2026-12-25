import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Radio } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

const FREQUENCIES = [433.0, 868.0, 915.0] as const;
const SPREADING_FACTORS = [7, 8, 9, 10, 11, 12] as const;
const BANDWIDTHS = [125.0, 250.0, 500.0] as const;
const CODING_RATES = [
  { val: 5, label: "4/5" },
  { val: 6, label: "4/6" },
  { val: 7, label: "4/7" },
  { val: 8, label: "4/8" },
] as const;

export const LoraP2pNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const validationReport = useFlowStore((s) => s.validationReport);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const frequencyMhz = nodeData.frequencyMhz ?? 915.0;
  const spreadingFactor = nodeData.spreadingFactor ?? 7;
  const bandwidthKhz = nodeData.bandwidthKhz ?? 125.0;
  const codingRate = nodeData.codingRate ?? 5;
  const txPowerDbm = nodeData.txPowerDbm ?? 17;
  const spiCsPin = nodeData.spiCsPin ?? profile.defaultPins.loraCs;
  const resetPin = nodeData.resetPin ?? profile.defaultPins.loraRst;
  const irqPin = nodeData.irqPin ?? profile.defaultPins.loraIrq;

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "LoRa P2P Sub-1GHz"}
      subtitle={`${frequencyMhz}MHz • SF${spreadingFactor} • ${txPowerDbm}dBm`}
      category="cloud"
      icon={<Radio size={14} className="text-apple-teal" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="tx"
        dataType="string"
        label="tx packet"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="trigger"
        dataType="trigger"
        label="tx trigger"
        style={{ top: "65%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="rx"
        dataType="string"
        label="rx payload"
        style={{ top: "25%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="rssi"
        dataType="analog"
        label="rssi (dBm)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="snr"
        dataType="analog"
        label="snr (dB)"
        style={{ top: "75%" }}
      />

      <div className="space-y-2 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Frequency</label>
            <select
              value={frequencyMhz}
              onChange={(e) => updateNodeData(id, { frequencyMhz: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              {FREQUENCIES.map((f) => (
                <option key={f} value={f}>{f} MHz</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Spreading Factor</label>
            <select
              value={spreadingFactor}
              onChange={(e) => updateNodeData(id, { spreadingFactor: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              {SPREADING_FACTORS.map((sf) => (
                <option key={sf} value={sf}>SF{sf}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">BW kHz</label>
            <select
              value={bandwidthKhz}
              onChange={(e) => updateNodeData(id, { bandwidthKhz: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            >
              {BANDWIDTHS.map((bw) => (
                <option key={bw} value={bw}>{bw}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">CR Rate</label>
            <select
              value={codingRate}
              onChange={(e) => updateNodeData(id, { codingRate: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            >
              {CODING_RATES.map((cr) => (
                <option key={cr.val} value={cr.val}>{cr.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Tx dBm</label>
            <input
              type="number"
              min={2}
              max={20}
              value={txPowerDbm}
              onChange={(e) => updateNodeData(id, { txPowerDbm: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">NSS / CS</label>
            <select
              value={spiCsPin}
              onChange={(e) => updateNodeData(id, { spiCsPin: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`cs-${p.number}`} value={p.number}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">RST Pin</label>
            <select
              value={resetPin}
              onChange={(e) => updateNodeData(id, { resetPin: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`rst-${p.number}`} value={p.number}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">DIO0 IRQ</label>
            <select
              value={irqPin}
              onChange={(e) => updateNodeData(id, { irqPin: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`irq-${p.number}`} value={p.number}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
