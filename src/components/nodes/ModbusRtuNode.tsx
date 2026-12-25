import React, { useEffect, useMemo } from "react";
import { Position, useUpdateNodeInternals, type NodeProps } from "@xyflow/react";
import { Cpu } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import {
  MAX_VISIBLE_MODBUS_WRITE_HANDLES,
  resolveModbusRegisterMap,
} from "../../services/codegen/modbus_register_map";
import type { FlowGraph, FlowNode, FlowNodeData } from "../../types/graph";

const BAUD_RATES = [9600, 19200, 38400, 57600, 115200] as const;

export const ModbusRtuNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const validationReport = useFlowStore((s) => s.validationReport);
  const isLocked = useFlowStore((s) => s.isLocked);
  const editableFields = useFlowStore((s) => s.editableFields);
  const nodes = useFlowStore((s) => s.nodes);
  const edges = useFlowStore((s) => s.edges);
  const updateNodeInternals = useUpdateNodeInternals();

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const isEditable = (field: string) => !isLocked || editableFields.includes(field);

  const expectedPort =
    profile.modbusSerial === "Serial1" ? 1 : profile.modbusSerial === "Serial2" ? 2 : undefined;
  const hasPortConflict =
    (profile.modbusSerial === "Serial1" &&
      nodeData.uartPort !== undefined &&
      nodeData.uartPort !== 1) ||
    (profile.modbusSerial === "Serial2" &&
      nodeData.uartPort !== undefined &&
      ![1, 2].includes(nodeData.uartPort));

  const slaveId = nodeData.slaveId ?? 1;
  const functionCode = nodeData.functionCode ?? 3;
  const registerAddr = nodeData.registerAddr ?? 1;
  const registerCount = nodeData.registerCount ?? 1;
  const baudRate = nodeData.baudRate ?? 9600;
  const rxPin = nodeData.rxPin ?? profile.defaultPins.modbusRx;
  const txPin = nodeData.txPin ?? profile.defaultPins.modbusTx;
  const dePin = nodeData.dePin ?? profile.defaultPins.modbusDe;
  const pollIntervalMs = nodeData.pollIntervalMs ?? 1000;

  const regMap = useMemo(() => {
    const selfNode: FlowNode = { id, type: "modbus_rtu", data: nodeData };
    const flowNodes: FlowNode[] = nodes.map((n) => ({
      id: n.id,
      type: n.type || "unknown",
      position: n.position,
      data: n.id === id ? nodeData : n.data,
    }));
    if (!flowNodes.some((n) => n.id === id)) {
      flowNodes.push(selfNode);
    }
    const flowGraph: FlowGraph = {
      targetId: "",
      nodes: flowNodes,
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle ?? undefined,
        target: e.target,
        targetHandle: e.targetHandle ?? undefined,
      })),
    };
    return resolveModbusRegisterMap(selfNode, flowGraph);
  }, [id, nodeData, nodes, edges]);

  const visibleWriteHandles =
    functionCode === 6
      ? Math.min(regMap.effectiveRegCount, MAX_VISIBLE_MODBUS_WRITE_HANDLES)
      : 1;

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, visibleWriteHandles, updateNodeInternals]);

  const getWriteHandleTop = (idx: number, count: number): string => {
    if (count <= 1) return "65%";
    const step = 58 / (count - 1);
    return `${(30 + idx * step).toFixed(1)}%`;
  };

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "RS485 Modbus Master"}
      subtitle={
        hasPortConflict
          ? `Serial${nodeData.uartPort} (invalid) • Slave ${slaveId} • FC0${functionCode}`
          : `${profile.modbusSerial} • Slave ${slaveId} • FC0${functionCode}`
      }
      category="io"
      icon={<Cpu size={14} className="text-apple-amber" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="trigger"
        dataType="trigger"
        label="poll trigger"
        style={{ top: visibleWriteHandles > 1 ? "14%" : "35%" }}
      />
      {Array.from({ length: visibleWriteHandles }).map((_, idx) => {
        const handleId = idx === 0 ? "write_val" : `write_val_${idx}`;
        const addr = regMap.startAddress + idx;
        const label =
          visibleWriteHandles > 1
            ? `Reg ${idx} (Addr ${addr})`
            : `write value (FC06, Addr ${addr})`;
        return (
          <TypedHandle
            key={handleId}
            type="target"
            position={Position.Left}
            id={handleId}
            dataType="analog"
            label={label}
            style={{ top: getWriteHandleTop(idx, visibleWriteHandles) }}
          />
        );
      })}
      <TypedHandle
        type="source"
        position={Position.Right}
        id="value"
        dataType="analog"
        label="register value"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="status"
        dataType="string"
        label="comm status"
        style={{ top: "65%" }}
      />

      <div className="space-y-2 text-xs">
        {hasPortConflict && expectedPort !== undefined && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-apple-amber/15 border border-apple-amber/40 text-apple-amber text-[10px]">
            <span>Serial{nodeData.uartPort} unsupported on {profile.displayName}.</span>
            <button
              type="button"
              disabled={!isEditable("uartPort")}
              onClick={() => updateNodeData(id, { uartPort: expectedPort })}
              className="px-1.5 py-0.5 rounded bg-apple-amber text-black font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50"
            >
              Fix -&gt; {profile.modbusSerial}
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Slave ID (1-247)</label>
            <input
              type="number"
              min={1}
              max={247}
              value={slaveId}
              onChange={(e) => updateNodeData(id, { slaveId: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Function Code</label>
            <select
              value={functionCode}
              onChange={(e) => updateNodeData(id, { functionCode: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              <option value={3}>FC03: Read Holding</option>
              <option value={6}>FC06: Write Single</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Register Addr</label>
            <input
              type="number"
              min={0}
              max={65535}
              value={registerAddr}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                const clamped = Number.isFinite(parsed)
                  ? Math.max(0, Math.min(65535, parsed))
                  : 0;
                updateNodeData(id, { registerAddr: clamped });
              }}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Reg Count</label>
            <input
              type="number"
              min={1}
              max={125}
              value={registerCount}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                const clamped = Number.isFinite(parsed)
                  ? Math.max(1, Math.min(125, parsed))
                  : 1;
                updateNodeData(id, { registerCount: clamped });
              }}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Baud</label>
            <select
              value={baudRate}
              onChange={(e) => updateNodeData(id, { baudRate: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            >
              {BAUD_RATES.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">DE Pin</label>
            <select
              value={dePin}
              onChange={(e) => updateNodeData(id, { dePin: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`de-${p.number}`} value={p.number}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Poll ms</label>
            <input
              type="number"
              min={50}
              step={50}
              value={pollIntervalMs}
              onChange={(e) => updateNodeData(id, { pollIntervalMs: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1 py-1 text-[11px] text-apple-text focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">
              RX Pin ({profile.modbusSerial})
            </label>
            <select
              aria-label="Modbus RX Pin"
              value={rxPin}
              onChange={(e) => updateNodeData(id, { rxPin: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1.5 py-1 text-[11px] text-apple-text focus:outline-none font-mono"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`mb-rx-${p.number}`} value={p.number}>{p.name}</option>
              )) || <option value={rxPin}>GPIO{rxPin}</option>}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">
              TX Pin ({profile.modbusSerial})
            </label>
            <select
              aria-label="Modbus TX Pin"
              value={txPin}
              onChange={(e) => updateNodeData(id, { txPin: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-1.5 py-1 text-[11px] text-apple-text focus:outline-none font-mono"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`mb-tx-${p.number}`} value={p.number}>{p.name}</option>
              )) || <option value={txPin}>GPIO{txPin}</option>}
            </select>
          </div>
        </div>

        {(functionCode === 6 || regMap.entries.length > 0) && (
          <div className="pt-1.5 border-t border-apple-borderSubtle space-y-1">
            <div className="flex items-center justify-between text-[9px] text-apple-muted font-mono">
              <span>Register Map</span>
              <span>
                Addr {regMap.startAddress}..{regMap.startAddress + regMap.effectiveRegCount - 1}
              </span>
            </div>
            {regMap.entries.length > 0 ? (
              <div className="space-y-0.5">
                {regMap.entries.slice(0, MAX_VISIBLE_MODBUS_WRITE_HANDLES).map((entry) => (
                  <div
                    key={entry.edgeId}
                    className="text-[9px] font-mono text-apple-text truncate"
                    title={`Addr ${entry.registerAddress} (reg[${entry.regIndex}]) <- ${entry.sourceLabel}`}
                  >
                    Addr {entry.registerAddress} (reg[{entry.regIndex}]) &lt;- {entry.sourceLabel}
                  </div>
                ))}
                {regMap.entries.length > MAX_VISIBLE_MODBUS_WRITE_HANDLES && (
                  <div className="text-[9px] font-mono text-apple-muted">
                    +{regMap.entries.length - MAX_VISIBLE_MODBUS_WRITE_HANDLES} more mapped input(s)
                  </div>
                )}
              </div>
            ) : (
              <div className="text-[9px] text-apple-muted italic">
                Connect inputs to write handles for sequential FC06 mapping.
              </div>
            )}
            {functionCode === 6 && regMap.autoExpanded && (
              <div className="text-[9px] text-apple-amber font-medium">
                Count auto-expanded to {regMap.effectiveRegCount} in firmware
              </div>
            )}
            {functionCode !== 6 && regMap.entries.length > 0 && (
              <div className="text-[9px] text-apple-amber font-medium">
                FC0{functionCode} is read-only — select FC06 to write registers
              </div>
            )}
          </div>
        )}
      </div>
    </BaseNode>
  );
};
