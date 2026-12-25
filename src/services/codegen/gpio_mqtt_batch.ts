import type { FlowGraph, FlowNode } from "../../types/graph";
import { getMqttPubFuncName } from "./mqtt_ingress";
import { getTargetProfile } from "./target_profile";
import { escapeCString } from "./utils";

export const MQTT_PACKET_HEADROOM_BYTES = 128;
export const ESP32_BATCH_MAX_BYTES = 1024;
export const ESP8266_TLS_BATCH_MAX_BYTES = 896;

export interface MqttTlsBufferSizing {
  lastPayloadSize: number;
  clientBufferSize: number;
}

export interface GpioMqttSourceEntry {
  sourceNodeId: string;
  gpioNodeId: string;
  pinConst: string;
  label: string;
  stateExpr: string;
}

export interface GpioMqttBatchDest {
  dstNode: FlowNode;
  dstSafeId: string;
  pendingVar: string;
  hasTrigger: boolean;
  bufSize: number;
  entries: GpioMqttSourceEntry[];
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function getPinConst(nodeId: string): string {
  return `PIN_${nodeId.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
}

/**
 * Sanitizes a user-configured GPIO label for safe runtime JSON inside a C++ string literal.
 * Strips control chars, caps length to 24 chars, JSON-escapes quotes/backslashes,
 * and then C-escapes for safe compilation. Always passed via `%s` (never format-interpolated).
 */
export function escapeJsonLabelForC(rawLabel: string | undefined, fallbackId: string): string {
  const clean = (s: string) => s.replace(/[\x00-\x1f\x7f-\x9f]/g, "").trim();
  const base = (clean(rawLabel ?? "") || clean(fallbackId) || "GPIO").slice(0, 24);
  const jsonEscaped = base.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return escapeCString(jsonEscaped);
}

/**
 * Collects all `mqtt_pub` and `mqtt_tls` destinations fed by 2 or more GPIO input sources
 * (direct `gpio_in`, debounced `gpio_in -> debounce`, or mixed). Destinations with only
 * 1 GPIO input are intentionally omitted to preserve 100% backward-compatible single-pin payloads.
 */
export function collectMultiGpioMqttDestinations(
  graph: FlowGraph,
  isEsp8266Input?: boolean
): Map<string, GpioMqttBatchDest> {
  const isEsp8266 = isEsp8266Input ?? getTargetProfile(graph.targetId).isEsp8266;
  const candidates = new Map<string, { dstNode: FlowNode; entries: GpioMqttSourceEntry[] }>();
  const gpioInNodes = graph.nodes.filter((n) => n.type === "gpio_in");

  const addEntry = (dstNode: FlowNode, entry: GpioMqttSourceEntry) => {
    let bucket = candidates.get(dstNode.id);
    if (!bucket) {
      bucket = { dstNode, entries: [] };
      candidates.set(dstNode.id, bucket);
    }
    if (!bucket.entries.some((e) => e.sourceNodeId === entry.sourceNodeId)) {
      bucket.entries.push(entry);
    }
  };

  for (const di of gpioInNodes) {
    const diId = sanitizeId(di.id);
    const pinConst = getPinConst(di.id);
    const outEdges = graph.edges.filter((e) => e.source === di.id);

    for (const edge of outEdges) {
      const target = graph.nodes.find((n) => n.id === edge.target);
      if (!target) continue;

      if (
        target.type === "mqtt_pub" ||
        (target.type === "mqtt_tls" && edge.targetHandle !== "trigger")
      ) {
        addEntry(target, {
          sourceNodeId: di.id,
          gpioNodeId: di.id,
          pinConst,
          label: escapeJsonLabelForC(di.data.label, di.id),
          stateExpr: `gpioState_${diId}`,
        });
      } else if (target.type === "debounce") {
        const debId = sanitizeId(target.id);
        const debEdges = graph.edges.filter((e) => e.source === target.id);
        for (const debEdge of debEdges) {
          const dst = graph.nodes.find((n) => n.id === debEdge.target);
          if (!dst) continue;
          if (
            dst.type === "mqtt_pub" ||
            (dst.type === "mqtt_tls" && debEdge.targetHandle !== "trigger")
          ) {
            addEntry(dst, {
              sourceNodeId: target.id,
              gpioNodeId: di.id,
              pinConst,
              label: escapeJsonLabelForC(di.data.label || target.data.label, di.id),
              stateExpr: `debStable_${debId}`,
            });
          }
        }
      }
    }
  }

  const batchMap = new Map<string, GpioMqttBatchDest>();
  for (const [dstId, { dstNode, entries }] of candidates.entries()) {
    if (entries.length < 2) continue;
    const dstSafeId = sanitizeId(dstId);
    const maxCap =
      dstNode.type === "mqtt_tls" && isEsp8266 ? ESP8266_TLS_BATCH_MAX_BYTES : ESP32_BATCH_MAX_BYTES;
    const bufSize = Math.min(maxCap, Math.max(256, entries.length * 96 + 32));
    const hasTrigger =
      dstNode.type === "mqtt_tls" &&
      graph.edges.some((e) => e.target === dstId && e.targetHandle === "trigger");
    batchMap.set(dstId, {
      dstNode,
      dstSafeId,
      pendingVar: `mqttBatchPending_${dstSafeId}`,
      hasTrigger,
      bufSize,
      entries,
    });
  }

  return batchMap;
}

export function getMqttTlsBufferSizing(
  batch: GpioMqttBatchDest | undefined,
  isEsp8266: boolean
): MqttTlsBufferSizing {
  if (!batch) {
    return { lastPayloadSize: 256, clientBufferSize: 1024 };
  }
  const lastPayloadSize = Math.max(256, batch.bufSize);
  const clientBufferSize = isEsp8266
    ? Math.max(1024, batch.bufSize + MQTT_PACKET_HEADROOM_BYTES)
    : Math.min(1280, Math.max(1024, batch.bufSize + MQTT_PACKET_HEADROOM_BYTES));
  return { lastPayloadSize, clientBufferSize };
}

export function emitGpioBatchHelperFunction(): string[] {
  return [
    "static void appendGpioStatusJson(",
    "  char* buf,",
    "  size_t bufSize,",
    "  size_t* pos,",
    "  bool isFirst,",
    "  int pin,",
    "  const char* label,",
    "  bool state",
    ") {",
    "  if (!buf || !pos || bufSize < 4 || *pos >= bufSize - 3) return;",
    "  bool needComma = !isFirst && (*pos > 0 && buf[*pos - 1] != '[');",
    "  char item[128];",
    '  int n = snprintf(item, sizeof(item), "%s{\\"pin\\":%d,\\"label\\":\\"%s\\",\\"state\\":%s,\\"value\\":%d}", needComma ? "," : "", pin, label ? label : "", state ? "true" : "false", state ? 1 : 0);',
    "  if (n <= 0 || (size_t)n >= sizeof(item)) return;",
    "  if (*pos + (size_t)n > bufSize - 3) return;",
    "  memcpy(buf + *pos, item, (size_t)n);",
    "  *pos += (size_t)n;",
    "  buf[*pos] = '\\0';",
    "}\n",
  ];
}

export function emitGpioBatchFlushBlocks(batchMap: Map<string, GpioMqttBatchDest>): {
  lines: string[];
  requiredMqttBufferSize: number;
} {
  const lines: string[] = [];
  let maxPubBufSize = 0;

  for (const batch of batchMap.values()) {
    if (batch.dstNode.type === "mqtt_pub") {
      maxPubBufSize = Math.max(maxPubBufSize, batch.bufSize);
    }
    const payloadVar = `diBatchPayload_${batch.dstSafeId}`;
    const tlsId = batch.dstNode.type === "mqtt_tls" ? batch.dstSafeId : "";

    const guard =
      batch.dstNode.type === "mqtt_pub"
        ? `  if (${batch.pendingVar} && mqttClient.connected()) {`
        : batch.hasTrigger
          ? `  if (${batch.pendingVar}) {`
          : `  if (${batch.pendingVar} && mqttTlsClient_${tlsId}.connected()) {`;

    lines.push(
      guard,
      `    char ${payloadVar}[${batch.bufSize}];`,
      `    size_t pos = 0;`,
      `    int hdr = snprintf(${payloadVar}, sizeof(${payloadVar}), "{\\"inputs\\":[");`,
      `    if (hdr > 0 && (size_t)hdr < sizeof(${payloadVar}) - 2) {`,
      `      pos = (size_t)hdr;`,
      `    }`
    );

    batch.entries.forEach((entry, idx) => {
      lines.push(
        `    appendGpioStatusJson(${payloadVar}, sizeof(${payloadVar}), &pos, ${idx === 0 ? "true" : "false"}, ${entry.pinConst}, "${entry.label}", ${entry.stateExpr});`
      );
    });

    lines.push(
      `    if (pos + 2 < sizeof(${payloadVar})) {`,
      `      ${payloadVar}[pos++] = ']';`,
      `      ${payloadVar}[pos++] = '}';`,
      `      ${payloadVar}[pos] = '\\0';`,
      `    }`
    );

    if (batch.dstNode.type === "mqtt_pub") {
      lines.push(
        `    if (${getMqttPubFuncName(batch.dstNode.id)}(${payloadVar})) {`,
        `      ${batch.pendingVar} = false;`,
        `    }`
      );
    } else if (batch.hasTrigger) {
      lines.push(
        `    cacheMqttTlsPayload_${tlsId}(${payloadVar});`,
        `    ${batch.pendingVar} = false;`
      );
    } else {
      lines.push(
        `    publishMqttTls_${tlsId}(${payloadVar});`,
        `    ${batch.pendingVar} = false;`
      );
    }

    lines.push("  }");
  }

  const requiredMqttBufferSize =
    maxPubBufSize > 0
      ? Math.min(1280, Math.max(512, maxPubBufSize + MQTT_PACKET_HEADROOM_BYTES))
      : 512;

  return { lines, requiredMqttBufferSize };
}
