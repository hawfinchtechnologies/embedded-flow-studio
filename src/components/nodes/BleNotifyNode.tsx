import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Bluetooth } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const BleNotifyNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const deviceName = nodeData.deviceName || "ESP32-Flow-BLE";
  const serviceUuid = nodeData.serviceUuid || "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
  const charUuid = nodeData.charUuid || "beb5483e-36e1-4688-b7f5-ea07361b26a8";

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "BLE GATT Server"}
      subtitle={deviceName}
      category="cloud"
      icon={<Bluetooth size={14} className="text-apple-teal" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="notify"
        dataType="string"
        label="notify (stream to client)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="write"
        dataType="string"
        label="write (received from client)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2 text-xs">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Advertised Name (max 29)</label>
          <input
            type="text"
            maxLength={29}
            value={deviceName}
            onChange={(e) => updateNodeData(id, { deviceName: e.target.value })}
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
          />
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Service UUID</label>
          <input
            type="text"
            value={serviceUuid}
            onChange={(e) => updateNodeData(id, { serviceUuid: e.target.value })}
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text font-mono text-[10px]"
          />
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Characteristic UUID</label>
          <input
            type="text"
            value={charUuid}
            onChange={(e) => updateNodeData(id, { charUuid: e.target.value })}
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text font-mono text-[10px]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 items-center">
          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-apple-muted">
            <input
              type="checkbox"
              checked={nodeData.notifyOnChange ?? true}
              onChange={(e) => updateNodeData(id, { notifyOnChange: e.target.checked })}
              className="rounded border-apple-border text-apple-teal"
            />
            On Change Only
          </label>
          <div>
            <input
              type="number"
              min={10}
              step={100}
              placeholder="Rate ms"
              value={nodeData.notifyIntervalMs ?? 1000}
              onChange={(e) => updateNodeData(id, { notifyIntervalMs: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
            />
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
