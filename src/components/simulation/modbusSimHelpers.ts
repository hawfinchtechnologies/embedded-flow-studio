import type { FlowEdge, FlowNode } from "../../types/graph";
import { resolveModbusRegisterMap } from "../../services/codegen/modbus_register_map";
import type { SimIncomingEdge } from "./mqttSimHelpers";
import { parseMqttBoolPayload } from "./mqttSimHelpers";

/**
 * Converts a live signal value (boolean, number, or string) into a clamped 16-bit
 * unsigned Modbus holding-register value (`0..65535`), mirroring firmware behavior.
 */
export function toModbusRegisterValue(raw: unknown): number {
  if (typeof raw === "boolean") {
    return raw ? 1 : 0;
  }
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return 0;
    return Math.max(0, Math.min(65535, Math.round(raw)));
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      return Math.max(0, Math.min(65535, Math.round(num)));
    }
    return parseMqttBoolPayload(trimmed) ? 1 : 0;
  }
  return raw ? 1 : 0;
}

function formatModbusSimOutput(regs: number[], connected: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {
    reg0: regs[0] ?? 0,
    registers: regs,
    registersJson: JSON.stringify(regs),
    connected,
    default: regs[0] ?? 0,
  };
  for (let i = 1; i < regs.length; i++) {
    out[`reg${i}`] = regs[i];
  }
  return out;
}

/**
 * Simulates a `modbus_tcp` node using the shared `resolveModbusRegisterMap` resolver:
 * - When write inputs are wired (or in Server mode), maps each input to its exact holding
 *   register index with zero synthetic register fabrication (unmapped slots retain previous
 *   value or default to 0).
 * - When in Client mode with zero write inputs, preserves legacy read-mode simulation output.
 */
export function buildModbusTcpSimOutput(
  node: FlowNode,
  nodes: FlowNode[],
  edges: FlowEdge[],
  incoming: SimIncomingEdge[],
  prev: Record<string, unknown>,
  mock: Record<string, unknown>,
  tickCount: number
): Record<string, unknown> {
  const regMap = resolveModbusRegisterMap(node, { targetId: "", nodes, edges });
  const regCount = regMap.effectiveRegCount;
  const connected = mock.connected !== undefined ? Boolean(mock.connected) : true;
  const mode = (node.data.modbusTcpMode as string | undefined) ?? "client";

  if (regMap.entries.length === 0 && mode !== "server") {
    const reg0 =
      mock.reg0 !== undefined
        ? toModbusRegisterValue(mock.reg0)
        : Math.round(100 + 25 * Math.sin((tickCount * Math.PI) / 6));
    const regs = Array.from({ length: regCount }, (_, i) =>
      i === 0 ? reg0 : (reg0 + i * 10) & 0xffff
    );
    return formatModbusSimOutput(regs, connected);
  }

  const prevRegs = Array.isArray(prev.registers) ? (prev.registers as unknown[]) : [];
  const regs: number[] = Array.from({ length: regCount }, (_, idx) =>
    prevRegs[idx] !== undefined ? toModbusRegisterValue(prevRegs[idx]) : 0
  );

  const incomingByEdge = new Map<string, SimIncomingEdge>();
  for (const inc of incoming) {
    incomingByEdge.set(inc.edgeId, inc);
  }

  for (const entry of regMap.entries) {
    const inc = incomingByEdge.get(entry.edgeId);
    if (inc && inc.val !== undefined && entry.regIndex < regs.length) {
      regs[entry.regIndex] = toModbusRegisterValue(inc.val);
    }
  }

  if (mock.reg0 !== undefined && regs.length > 0) {
    regs[0] = toModbusRegisterValue(mock.reg0);
  }

  return formatModbusSimOutput(regs, connected);
}
