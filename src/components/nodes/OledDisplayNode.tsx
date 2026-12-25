import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Monitor } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile, TARGET_PROFILES } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

export const OledDisplayNode: React.FC<NodeProps> = ({ id, data }) => {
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
  const defaultSda = isEspTarget
    ? profile.defaultPins.i2cSda
    : currentTarget?.pins.find((p) => p.capabilities.includes("I2C_SDA"))?.number;
  const defaultScl = isEspTarget
    ? profile.defaultPins.i2cScl
    : currentTarget?.pins.find((p) => p.capabilities.includes("I2C_SCL"))?.number;
  const pinMissing = (pin?: number) =>
    pin !== undefined && Boolean(currentTarget && !currentTarget.pins.some((p) => p.number === pin));
  const hasStaleI2cPins =
    (defaultSda !== undefined && nodeData.i2cSda !== undefined && nodeData.i2cSda !== defaultSda) ||
    (defaultScl !== undefined && nodeData.i2cScl !== undefined && nodeData.i2cScl !== defaultScl) ||
    pinMissing(nodeData.i2cSda) ||
    pinMissing(nodeData.i2cScl);
  const isEditable = (field: string) => !isLocked || editableFields.includes(field);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const i2cAddr = nodeData.i2cAddr ?? 0x3c;
  const title = nodeData.displayTitle ?? "System Status";

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "OLED Display"}
      subtitle={`SSD1306 (0x${i2cAddr.toString(16).toUpperCase()}) 128x64`}
      category="io"
      icon={<Monitor size={14} className="text-apple-blue" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="line_1"
        dataType="string"
        label="line_1 (string/analog)"
        style={{ top: "30%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="line_2"
        dataType="string"
        label="line_2 (string/analog)"
        style={{ top: "55%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="progress"
        dataType="analog"
        label="progress (0.0 - 1.0)"
        style={{ top: "80%" }}
      />

      <div className="space-y-2 text-xs">
        {hasStaleI2cPins && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-apple-amber/15 border border-apple-amber/40 text-apple-amber text-[10px]">
            <span>
              Stale I2C pins ({nodeData.i2cSda ?? "?"}/{nodeData.i2cScl ?? "?"}) for{" "}
              {currentTarget?.name || profile.displayName}.
            </span>
            <button
              type="button"
              disabled={!isEditable("i2cSda") && !isEditable("i2cScl") && !isEditable("pin")}
              onClick={() =>
                updateNodeData(id, {
                  i2cSda: defaultSda ?? profile.defaultPins.i2cSda,
                  i2cScl: defaultScl ?? profile.defaultPins.i2cScl,
                })
              }
              className="px-1.5 py-0.5 rounded bg-apple-amber text-black font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50"
            >
              Fix -&gt; Default I2C
            </button>
          </div>
        )}
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Display Title (max 24)</label>
          <input
            type="text"
            maxLength={24}
            value={title}
            onChange={(e) => updateNodeData(id, { displayTitle: e.target.value })}
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">I2C Address</label>
            <select
              value={i2cAddr}
              onChange={(e) => updateNodeData(id, { i2cAddr: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text font-mono"
            >
              <option value={0x3c}>0x3C (Default)</option>
              <option value={0x3d}>0x3D (Alt)</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Dynamic Lines</label>
            <select
              value={nodeData.displayLines ?? 2}
              onChange={(e) => updateNodeData(id, { displayLines: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
            >
              <option value={1}>1 Line</option>
              <option value={2}>2 Lines</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1 text-[11px] text-apple-muted">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={nodeData.flipDisplay ?? false}
              onChange={(e) => updateNodeData(id, { flipDisplay: e.target.checked })}
              className="rounded border-apple-border text-apple-blue"
            />
            Flip 180°
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={nodeData.showProgressBar ?? true}
              onChange={(e) => updateNodeData(id, { showProgressBar: e.target.checked })}
              className="rounded border-apple-border text-apple-blue"
            />
            Progress Bar
          </label>
        </div>
      </div>
    </BaseNode>
  );
};
