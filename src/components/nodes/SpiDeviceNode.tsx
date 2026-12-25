import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { HardDrive } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile, TARGET_PROFILES } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

export const SpiDeviceNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const validationReport = useFlowStore((s) => s.validationReport);
  const isLocked = useFlowStore((s) => s.isLocked);
  const editableFields = useFlowStore((s) => s.editableFields);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const isEspTarget = Object.prototype.hasOwnProperty.call(TARGET_PROFILES, selectedTargetId);
  const defaultClk = isEspTarget ? profile.defaultPins.spiClk : undefined;
  const defaultMiso = isEspTarget ? profile.defaultPins.spiMiso : undefined;
  const defaultMosi = isEspTarget ? profile.defaultPins.spiMosi : undefined;
  const pinMissing = (pin?: number) =>
    pin !== undefined && Boolean(currentTarget && !currentTarget.pins.some((p) => p.number === pin));
  const hasStaleSpiBusPins =
    (defaultClk !== undefined && nodeData.spiClkPin !== undefined && nodeData.spiClkPin !== defaultClk) ||
    (defaultMiso !== undefined && nodeData.spiMisoPin !== undefined && nodeData.spiMisoPin !== defaultMiso) ||
    (defaultMosi !== undefined && nodeData.spiMosiPin !== undefined && nodeData.spiMosiPin !== defaultMosi) ||
    pinMissing(nodeData.spiClkPin) ||
    pinMissing(nodeData.spiMisoPin) ||
    pinMissing(nodeData.spiMosiPin);
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const spiCsPin = nodeData.spiCsPin ?? (currentTarget?.pins.find((p) => !p.isInputOnly)?.number ?? 5);
  const sdFileName = nodeData.sdFileName ?? "/datalog.txt";
  const maxFileSizeKb = nodeData.maxFileSizeKb ?? 512;
  const prependTimestamp = nodeData.prependTimestamp ?? true;

  const isEditable = (field: string) => !isLocked || editableFields.includes(field);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "SPI SD Logger"}
      subtitle={`CS: GPIO ${spiCsPin} • ${sdFileName}`}
      category="io"
      icon={<HardDrive size={14} className="text-apple-amber" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="data"
        dataType="string"
        label="log data string"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="trigger"
        dataType="trigger"
        label="flush trigger"
        style={{ top: "65%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="status"
        dataType="digital"
        label="card ready"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="bytesWritten"
        dataType="analog"
        label="bytes written"
        style={{ top: "65%" }}
      />

      <div className="space-y-2">
        {hasStaleSpiBusPins && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-apple-amber/15 border border-apple-amber/40 text-apple-amber text-[10px]">
            <span>
              Stale SPI bus pins ({nodeData.spiClkPin ?? "?"}/{nodeData.spiMisoPin ?? "?"}/
              {nodeData.spiMosiPin ?? "?"}) for {currentTarget?.name || profile.displayName}.
            </span>
            <button
              type="button"
              disabled={
                !isEditable("pin") &&
                !isEditable("spiClkPin") &&
                !isEditable("spiMisoPin") &&
                !isEditable("spiMosiPin")
              }
              onClick={() =>
                updateNodeData(id, {
                  spiClkPin: defaultClk ?? profile.defaultPins.spiClk,
                  spiMisoPin: defaultMiso ?? profile.defaultPins.spiMiso,
                  spiMosiPin: defaultMosi ?? profile.defaultPins.spiMosi,
                })
              }
              className="px-1.5 py-0.5 rounded bg-apple-amber text-black font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50"
            >
              Fix -&gt; Default SPI
            </button>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">CS GPIO</label>
          <select
            value={spiCsPin}
            disabled={!isEditable("pin")}
            onChange={(e) => updateNodeData(id, { spiCsPin: parseInt(e.target.value, 10) })}
            className="studio-select py-0.5 px-2 text-xs font-mono"
          >
            {currentTarget?.pins
              .filter((p) => !p.isInputOnly)
              .map((p) => (
                <option key={p.number} value={p.number}>
                  GPIO {p.number} ({p.name})
                </option>
              )) || <option value={5}>GPIO 5</option>}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Log Path</label>
          <input
            type="text"
            value={sdFileName}
            disabled={!isEditable("sdFileName")}
            onChange={(e) => updateNodeData(id, { sdFileName: e.target.value })}
            className="studio-input w-28 py-0.5 px-2 text-xs font-mono"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Max Size KB</label>
          <input
            type="number"
            min={1}
            max={65536}
            value={maxFileSizeKb}
            disabled={!isEditable("maxFileSizeKb")}
            onChange={(e) => updateNodeData(id, { maxFileSizeKb: parseInt(e.target.value, 10) || 512 })}
            className="studio-input w-20 py-0.5 px-2 text-xs font-mono"
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <label className="text-[10px] text-apple-muted font-mono">Prefix Timestamp</label>
          <input
            type="checkbox"
            checked={prependTimestamp}
            disabled={!isEditable("prependTimestamp")}
            onChange={(e) => updateNodeData(id, { prependTimestamp: e.target.checked })}
            className="accent-apple-blue w-3.5 h-3.5 cursor-pointer"
          />
        </div>
      </div>
    </BaseNode>
  );
};
