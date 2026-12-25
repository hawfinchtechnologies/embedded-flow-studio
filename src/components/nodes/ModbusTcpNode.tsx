import React, { useEffect, useMemo } from "react";
import { Position, useUpdateNodeInternals, type NodeProps } from "@xyflow/react";
import { Network } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowGraph, FlowNode, FlowNodeData } from "../../types/graph";
import {
  MAX_VISIBLE_MODBUS_WRITE_HANDLES,
  resolveModbusRegisterMap,
} from "../../services/codegen/modbus_register_map";

export const ModbusTcpNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);
  const isLocked = useFlowStore((s) => s.isLocked);
  const editableFields = useFlowStore((s) => s.editableFields);
  const nodes = useFlowStore((s) => s.nodes);
  const edges = useFlowStore((s) => s.edges);
  const updateNodeInternals = useUpdateNodeInternals();

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const mode = (nodeData.modbusTcpMode as "client" | "server") ?? "client";
  const serverIp = nodeData.serverIp ?? "192.168.1.100";
  const tcpPort = nodeData.tcpPort ?? 502;
  const unitId = nodeData.unitId ?? 1;
  const modbusFunction = nodeData.modbusFunction ?? 3;
  const startAddress = nodeData.startAddress ?? 0;
  const regCount = nodeData.regCount ?? 2;
  const pollIntervalMs = nodeData.pollIntervalMs ?? 1000;

  const regMap = useMemo(() => {
    const selfNode: FlowNode = { id, type: "modbus_tcp", data: nodeData };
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

  const visibleWriteHandles = Math.min(
    regMap.effectiveRegCount,
    MAX_VISIBLE_MODBUS_WRITE_HANDLES
  );

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, visibleWriteHandles, updateNodeInternals]);

  const getWriteHandleTop = (idx: number, count: number): string => {
    if (count <= 1) return "65%";
    const step = 58 / (count - 1);
    return `${(30 + idx * step).toFixed(1)}%`;
  };

  const isEditable = (field: string) => !isLocked || editableFields.includes(field);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Modbus TCP Client"}
      subtitle={`${mode.toUpperCase()} • Unit ${unitId} • Port ${tcpPort}`}
      category="network"
      icon={<Network size={14} className="text-apple-teal" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="trigger"
        dataType="trigger"
        label="poll query"
        style={{ top: visibleWriteHandles > 1 ? "14%" : "35%" }}
      />
      {Array.from({ length: visibleWriteHandles }).map((_, idx) => {
        const handleId = idx === 0 ? "writeVal" : `writeVal_${idx}`;
        const addr = regMap.startAddress + idx;
        const label =
          visibleWriteHandles > 1
            ? `Reg ${idx} (Addr ${addr})`
            : `write value (Addr ${addr})`;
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
        id="reg0"
        dataType="analog"
        label="register 0"
        style={{ top: "30%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="registersJson"
        dataType="string"
        label="all registers JSON"
        style={{ top: "55%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="connected"
        dataType="digital"
        label="tcp link state"
        style={{ top: "80%" }}
      />

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Mode</label>
          <select
            value={mode}
            disabled={!isEditable("modbusTcpMode")}
            onChange={(e) => updateNodeData(id, { modbusTcpMode: e.target.value })}
            className="studio-select py-0.5 px-2 text-xs font-mono"
          >
            <option value="client">Client (Master)</option>
            <option value="server">Server (Slave)</option>
          </select>
        </div>

        {mode === "client" && (
          <div className="flex items-center justify-between gap-2">
            <label className="text-[10px] text-apple-muted font-mono">Server IP</label>
            <input
              type="text"
              value={serverIp}
              disabled={!isEditable("serverIp")}
              onChange={(e) => updateNodeData(id, { serverIp: e.target.value })}
              className="studio-input w-28 py-0.5 px-2 text-xs font-mono"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center justify-between">
            <label className="text-[10px] text-apple-muted font-mono">Port</label>
            <input
              type="number"
              value={tcpPort}
              disabled={!isEditable("port")}
              onChange={(e) => updateNodeData(id, { tcpPort: parseInt(e.target.value, 10) || 502 })}
              className="studio-input w-14 py-0.5 px-1.5 text-xs font-mono"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="text-[10px] text-apple-muted font-mono">Unit ID</label>
            <input
              type="number"
              min={1}
              max={247}
              value={unitId}
              disabled={!isEditable("unitId")}
              onChange={(e) => updateNodeData(id, { unitId: parseInt(e.target.value, 10) || 1 })}
              className="studio-input w-12 py-0.5 px-1.5 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[10px] text-apple-muted font-mono">FC</label>
            <select
              value={modbusFunction}
              disabled={!isEditable("modbusFunction")}
              onChange={(e) => updateNodeData(id, { modbusFunction: parseInt(e.target.value, 10) })}
              className="studio-select py-0.5 px-1 text-xs font-mono"
            >
              <option value={3}>FC03</option>
              <option value={6}>FC06</option>
              <option value={16}>FC16</option>
            </select>
          </div>
          <div className="flex items-center justify-between">
            <label className="text-[10px] text-apple-muted font-mono">Addr</label>
            <input
              type="number"
              min={0}
              max={65535}
              value={startAddress}
              disabled={!isEditable("startAddress")}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                const clamped = Number.isFinite(parsed)
                  ? Math.max(0, Math.min(65535, parsed))
                  : 0;
                updateNodeData(id, { startAddress: clamped });
              }}
              className="studio-input w-12 py-0.5 px-1 text-xs font-mono"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="text-[10px] text-apple-muted font-mono">Count</label>
            <input
              type="number"
              min={1}
              max={125}
              value={regCount}
              disabled={!isEditable("regCount")}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                const clamped = Number.isFinite(parsed)
                  ? Math.max(1, Math.min(125, parsed))
                  : 1;
                updateNodeData(id, { regCount: clamped });
              }}
              className="studio-input w-10 py-0.5 px-1 text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Poll Cadence (ms)</label>
          <input
            type="number"
            min={100}
            max={60000}
            value={pollIntervalMs}
            disabled={!isEditable("pollIntervalMs")}
            onChange={(e) => updateNodeData(id, { pollIntervalMs: parseInt(e.target.value, 10) || 1000 })}
            className="studio-input w-20 py-0.5 px-2 text-xs font-mono"
          />
        </div>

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
              Connect inputs to register handles for sequential mapping.
            </div>
          )}
          {regMap.autoExpanded && (
            <div className="text-[9px] text-apple-amber font-medium">
              Count auto-expanded to {regMap.effectiveRegCount} in firmware
            </div>
          )}
          {mode === "client" && modbusFunction === 3 && regMap.entries.length > 0 && (
            <div className="text-[9px] text-apple-amber font-medium">
              FC03 is read-only — use Server mode or FC06/FC16 to write registers
            </div>
          )}
        </div>
      </div>
    </BaseNode>
  );
};
