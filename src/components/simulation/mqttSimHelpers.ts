import type { FlowEdge, FlowNode } from "../../types/graph";

export interface SimIncomingEdge {
  edgeId: string;
  sourceId: string;
  sourceHandle: string;
  targetHandle: string;
  val: unknown;
}

/**
 * Mirrors firmware MQTT boolean parsing (`"1"`, `"true"`, `"on"`, `"high"`, or positive numbers).
 * Prevents JavaScript `Boolean("0") === true` bugs in simulation.
 */
export function parseMqttBoolPayload(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0;
  if (typeof raw === "string") {
    const s = raw.trim().toLowerCase();
    if (!s || s === "0" || s === "false" || s === "off" || s === "low") return false;
    if (s === "1" || s === "true" || s === "on" || s === "high") return true;
    const num = Number(s);
    return Number.isFinite(num) && num > 0;
  }
  return Boolean(raw);
}

/**
 * Mirrors firmware multi-GPIO MQTT Publish batching:
 * when 2+ GPIO inputs (direct `gpio_in` or `gpio_in -> debounce`) feed an `mqtt_pub`/`mqtt_tls`
 * node, returns a single combined JSON snapshot `{"inputs":[...]}`.
 * When fewer than 2 GPIO inputs are connected, preserves single-input pass-through.
 */
export function buildMqttPubSimOutput(
  node: FlowNode,
  nodes: FlowNode[],
  edges: FlowEdge[],
  incoming: SimIncomingEdge[],
  mockInputs: Record<string, Record<string, unknown>>
): unknown {
  const entries: Array<{ pin: number; label: string; state: boolean; value: number }> = [];
  const seenSources = new Set<string>();

  for (const inc of incoming) {
    if (node.type === "mqtt_tls" && inc.targetHandle === "trigger") continue;
    if (seenSources.has(inc.sourceId)) continue;

    const src = nodes.find((n) => n.id === inc.sourceId);
    if (!src) continue;

    if (src.type === "gpio_in") {
      seenSources.add(inc.sourceId);
      const state =
        inc.val !== undefined
          ? Boolean(inc.val)
          : mockInputs[src.id]?.state !== undefined
            ? Boolean(mockInputs[src.id].state)
            : true;
      entries.push({
        pin: src.data.pin ?? 4,
        label: src.data.label || src.id,
        state,
        value: state ? 1 : 0,
      });
    } else if (src.type === "debounce") {
      const upEdge = edges.find((e) => e.target === src.id);
      const upGpio = upEdge ? nodes.find((n) => n.id === upEdge.source && n.type === "gpio_in") : undefined;
      if (upGpio) {
        seenSources.add(inc.sourceId);
        const state =
          inc.val !== undefined
            ? Boolean(inc.val)
            : mockInputs[upGpio.id]?.state !== undefined
              ? Boolean(mockInputs[upGpio.id].state)
              : true;
        entries.push({
          pin: upGpio.data.pin ?? 4,
          label: upGpio.data.label || src.data.label || upGpio.id,
          state,
          value: state ? 1 : 0,
        });
      }
    }
  }

  if (entries.length >= 2) {
    return JSON.stringify({ inputs: entries });
  }

  return incoming[0]?.val ?? true;
}
