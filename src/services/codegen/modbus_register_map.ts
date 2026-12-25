import type { FlowEdge, FlowGraph, FlowNode } from "../../types/graph";

export const MAX_MODBUS_REGS = 125;
export const MAX_VISIBLE_MODBUS_WRITE_HANDLES = 8;

export interface ModbusRegisterEntry {
  edgeId: string;
  sourceNodeId: string;
  sourceLabel: string;
  targetHandle?: string;
  regIndex: number;
  registerAddress: number;
}

export interface ModbusRegisterMap {
  startAddress: number;
  configuredRegCount: number;
  effectiveRegCount: number;
  autoExpanded: boolean;
  entries: ModbusRegisterEntry[];
  byEdgeId: Map<string, number>;
}

function clampInt(raw: unknown, fallback: number, minVal: number, maxVal: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(minVal, Math.min(maxVal, Math.round(num)));
}

/**
 * Parses an explicit write handle index:
 *   - `writeVal_<N>`, `write_val_<N>`, `reg_<N>`, `reg<N>` -> integer N in [0, 124]
 *   - Legacy/default `writeVal`, `write_val`, `""`, or `undefined` -> `null` (auto-assigned)
 */
export function parseModbusWriteHandleIndex(handle?: string): number | null {
  if (!handle) return null;
  const trimmed = handle.trim();
  const writeMatch = trimmed.match(/^(?:writeVal|write_val)_(\d+)$/);
  if (writeMatch) {
    const idx = parseInt(writeMatch[1], 10);
    return Number.isFinite(idx) && idx >= 0 && idx < MAX_MODBUS_REGS ? idx : null;
  }
  const regMatch = trimmed.match(/^reg_?(\d+)$/);
  if (regMatch) {
    const idx = parseInt(regMatch[1], 10);
    return Number.isFinite(idx) && idx >= 0 && idx < MAX_MODBUS_REGS ? idx : null;
  }
  return null;
}

/**
 * Parses an output register handle (`reg0`, `reg_1`, `reg2`) clamped to `[0, maxCount - 1]`.
 */
export function parseModbusReadHandleIndex(handle?: string, maxCount = MAX_MODBUS_REGS): number {
  const upper = Math.max(0, maxCount - 1);
  if (!handle) return 0;
  const match = handle.trim().match(/^reg_?(\d+)$/);
  if (!match) return 0;
  const idx = parseInt(match[1], 10);
  if (!Number.isFinite(idx) || idx < 0) return 0;
  return Math.min(idx, upper);
}

/**
 * Returns true if the incoming edge is a register-write data edge (not a poll/write trigger).
 */
export function isModbusWriteEdge(edge: FlowEdge, graph?: FlowGraph): boolean {
  if (edge.targetHandle === "trigger") return false;
  const srcNode = graph?.nodes.find((n) => n.id === edge.source);
  if (
    srcNode &&
    (srcNode.type === "interval_timer" || srcNode.type === "rtos_task") &&
    (!edge.targetHandle || edge.targetHandle === "trigger")
  ) {
    return false;
  }
  return true;
}

/**
 * Computes a deterministic, collision-free holding-register mapping for a `modbus_tcp`
 * or `modbus_rtu` node across codegen, node UI, and live simulator.
 */
export function resolveModbusRegisterMap(node: FlowNode, graph?: FlowGraph): ModbusRegisterMap {
  const isRtu = node.type === "modbus_rtu";
  const startAddress = clampInt(
    isRtu ? node.data.registerAddr : node.data.startAddress,
    isRtu ? 1 : 0,
    0,
    65535
  );
  const maxAllowedCount = Math.max(1, Math.min(MAX_MODBUS_REGS, 65536 - startAddress));
  const configuredRegCount = clampInt(
    isRtu ? node.data.registerCount : node.data.regCount,
    isRtu ? 1 : 2,
    1,
    maxAllowedCount
  );

  const writeEdges = (graph?.edges ?? []).filter(
    (e) => e.target === node.id && isModbusWriteEdge(e, graph)
  );

  const usedIndices = new Set<number>();
  const byEdgeId = new Map<string, number>();
  const deferred: FlowEdge[] = [];

  // Pass 1: Explicit indexed handles (writeVal_1, reg_2, etc.) claim exact offsets first
  for (const edge of writeEdges) {
    const explicitIdx = parseModbusWriteHandleIndex(edge.targetHandle);
    if (explicitIdx !== null && explicitIdx < maxAllowedCount && !usedIndices.has(explicitIdx)) {
      usedIndices.add(explicitIdx);
      byEdgeId.set(edge.id, explicitIdx);
    } else {
      deferred.push(edge);
    }
  }

  // Pass 2: Legacy/default writeVal edges & collided handles fill lowest unused offsets
  let nextIdx = 0;
  for (const edge of deferred) {
    while (usedIndices.has(nextIdx) && nextIdx < maxAllowedCount) {
      nextIdx += 1;
    }
    if (nextIdx < maxAllowedCount) {
      usedIndices.add(nextIdx);
      byEdgeId.set(edge.id, nextIdx);
      nextIdx += 1;
    } else {
      byEdgeId.set(edge.id, maxAllowedCount - 1);
    }
  }

  const entries: ModbusRegisterEntry[] = writeEdges
    .map((edge) => {
      const regIndex = byEdgeId.get(edge.id) ?? 0;
      const srcNode = graph?.nodes.find((n) => n.id === edge.source);
      const rawLabel = typeof srcNode?.data.label === "string" && srcNode.data.label.trim()
        ? srcNode.data.label.trim()
        : edge.source;
      return {
        edgeId: edge.id,
        sourceNodeId: edge.source,
        sourceLabel: rawLabel,
        targetHandle: edge.targetHandle,
        regIndex,
        registerAddress: startAddress + regIndex,
      };
    })
    .sort((a, b) => a.regIndex - b.regIndex);

  const requiredRegCount =
    entries.length > 0 ? Math.max(...entries.map((e) => e.regIndex)) + 1 : 0;
  const effectiveRegCount = Math.min(
    maxAllowedCount,
    Math.max(configuredRegCount, requiredRegCount)
  );

  return {
    startAddress,
    configuredRegCount,
    effectiveRegCount,
    autoExpanded: effectiveRegCount > configuredRegCount,
    entries,
    byEdgeId,
  };
}

/**
 * Resolves the exact 0-based register index for a single write edge targeting a Modbus node.
 */
export function resolveModbusEdgeRegisterIndex(
  edge: FlowEdge,
  node: FlowNode,
  graph?: FlowGraph
): number {
  const regMap = resolveModbusRegisterMap(node, graph);
  const mapped = regMap.byEdgeId.get(edge.id);
  if (mapped !== undefined) return mapped;
  const parsed = parseModbusWriteHandleIndex(edge.targetHandle);
  if (parsed !== null) {
    return Math.min(parsed, Math.max(0, regMap.effectiveRegCount - 1));
  }
  return 0;
}
