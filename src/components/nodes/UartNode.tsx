import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Radio } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

const BAUD_RATES = [9600, 19200, 38400, 57600, 115200, 230400] as const;

export const UartNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const validationReport = useFlowStore((s) => s.validationReport);
  const isLocked = useFlowStore((s) => s.isLocked);
  const editableFields = useFlowStore((s) => s.editableFields);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const isEditable = (field: string) => !isLocked || editableFields.includes(field);

  const availablePorts = profile.uartPorts.length > 0 ? profile.uartPorts : [1, 2];
  const rawPort = nodeData.uartPort ?? profile.defaultPins.uartPort;
  const hasPortConflict =
    profile.uartPorts.length > 0 &&
    nodeData.uartPort !== undefined &&
    !profile.uartPorts.includes(nodeData.uartPort);
  const defaultPort = availablePorts[0];
  const uartPort = availablePorts.includes(rawPort) ? rawPort : defaultPort;
  const baudRate = nodeData.baudRate ?? 115200;
  const rxPin = nodeData.rxPin ?? profile.defaultPins.uartRx;
  const txPin = nodeData.txPin ?? profile.defaultPins.uartTx;

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "UART Transceiver"}
      subtitle={
        profile.isEsp8266
          ? `SoftwareSerial • ${baudRate} baud`
          : hasPortConflict
            ? `Serial${rawPort} (invalid) • ${baudRate} baud`
            : `Serial${uartPort} • ${baudRate} baud`
      }
      category="io"
      icon={<Radio size={14} className="text-apple-blue" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="tx"
        dataType="string"
        label="tx (string payload)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="rx"
        dataType="string"
        label="rx (line received)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2 text-xs">
        {hasPortConflict && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-apple-amber/15 border border-apple-amber/40 text-apple-amber text-[10px]">
            <span>Serial{rawPort} unsupported on {profile.displayName}.</span>
            <button
              type="button"
              disabled={!isEditable("uartPort")}
              onClick={() => updateNodeData(id, { uartPort: defaultPort })}
              className="px-1.5 py-0.5 rounded bg-apple-amber text-black font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50"
            >
              Fix -&gt; Serial{defaultPort}
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">
              {profile.isEsp8266 ? "Serial Driver" : "Hardware Port"}
            </label>
            {profile.isEsp8266 ? (
              <div className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-blue font-mono whitespace-nowrap">
                SoftwareSerial
              </div>
            ) : (
              <select
                aria-label="UART Hardware Port"
                value={uartPort}
                onChange={(e) => updateNodeData(id, { uartPort: Number(e.target.value) })}
                className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
              >
                {availablePorts.map((portNum) => (
                  <option key={portNum} value={portNum}>
                    UART {portNum} (Serial{portNum})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Baud Rate</label>
            <select
              value={baudRate}
              onChange={(e) => updateNodeData(id, { baudRate: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              {BAUD_RATES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">RX Pin</label>
            <select
              value={rxPin}
              onChange={(e) => updateNodeData(id, { rxPin: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`rx-${p.number}`} value={p.number}>
                  {p.name} ({p.number})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">TX Pin</label>
            <select
              value={txPin}
              onChange={(e) => updateNodeData(id, { txPin: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`tx-${p.number}`} value={p.number}>
                  {p.name} ({p.number})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Mode</label>
            <select
              value={nodeData.uartMode || "rxtx"}
              onChange={(e) => updateNodeData(id, { uartMode: e.target.value as "rx" | "tx" | "rxtx" })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              <option value="rxtx">RX & TX (Full)</option>
              <option value="rx">RX Only</option>
              <option value="tx">TX Only</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Delimiter</label>
            <input
              type="text"
              value={nodeData.delimiter ?? "\\n"}
              onChange={(e) => updateNodeData(id, { delimiter: e.target.value })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text font-mono"
            />
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
