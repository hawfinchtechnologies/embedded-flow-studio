import type { FlowGraph } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { generateModbusSection, sanitizeModbusId } from "./modbus";
import { generateLoraSection, sanitizeLoraId } from "./lora";
import { generateOtaSection, sanitizeOtaId } from "./ota";
import { generateMqttTlsSection, sanitizeMqttTlsId } from "./mqtt_tls";
import {
  emitModbusRtuPollAndRoute,
  routeDownstreamSignal,
  routeFromEdge,
} from "./signal_router";

export interface IndustrialSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export function generateIndustrialSection(
  graph: FlowGraph,
  obfuscate = false,
  triggeredModbusIds: Set<string> = new Set(),
  maskKey = 0x5a,
  profileInput?: TargetProfile
): IndustrialSection {
  const profile = profileInput ?? getTargetProfile(graph.targetId);
  const modbusNodes = graph.nodes.filter((n) => n.type === "modbus_rtu");
  const loraNodes = graph.nodes.filter((n) => n.type === "lora_p2p");
  const otaNodes = graph.nodes.filter((n) => n.type === "ota_update");
  const mqttTlsNodes = graph.nodes.filter((n) => n.type === "mqtt_tls");

  const nonDirectTriggerModbusIds = new Set<string>();
  for (const node of modbusNodes) {
    const hasNonDirectTrigger = graph.edges.some((e) => {
      if (e.target !== node.id || e.targetHandle !== "trigger") return false;
      const src = graph.nodes.find((n) => n.id === e.source);
      return src && src.type !== "interval_timer" && src.type !== "rtos_task";
    });
    if (hasNonDirectTrigger) {
      nonDirectTriggerModbusIds.add(node.id);
    }
  }
  const effectiveTriggeredModbusIds = new Set<string>([
    ...triggeredModbusIds,
    ...nonDirectTriggerModbusIds,
  ]);

  const modbusSec = generateModbusSection(modbusNodes, effectiveTriggeredModbusIds, profile, graph);
  const loraSec = generateLoraSection(loraNodes, profile);
  const otaSec = generateOtaSection(otaNodes, graph, obfuscate, maskKey, profile);
  const mqttTlsSec = generateMqttTlsSection(mqttTlsNodes, obfuscate, graph, maskKey, profile);

  const headerSet = new Set<string>([
    ...modbusSec.headers,
    ...loraSec.headers,
    ...otaSec.headers,
    ...mqttTlsSec.headers,
  ]);

  const loop: string[] = [];

  // 1. High-priority OTA servicing & status dispatch at start of industrial loop
  if (otaSec.loop.length > 0) {
    loop.push(...otaSec.loop);
  }
  for (const otaNode of otaNodes) {
    const cleanId = sanitizeOtaId(otaNode.id);
    loop.push(
      `  if (otaStatusDirty_${cleanId}) {`,
      `    otaStatusDirty_${cleanId} = false;`
    );
    routeDownstreamSignal(
      graph,
      otaNode.id,
      { kind: "string", expr: `otaStatus_${cleanId}`, stringExpr: `otaStatus_${cleanId}` },
      "    ",
      loop,
      new Set(),
      "status"
    );
    loop.push(`  }`);
  }

  // 2. Modbus RTU Polling & Downstream Dispatch
  for (const node of modbusNodes) {
    const cleanId = sanitizeModbusId(node.id);
    const rawPoll = Number(node.data.pollIntervalMs ?? 1000);
    const pollInterval = Math.max(50, Number.isFinite(rawPoll) ? Math.round(rawPoll) : 1000);
    const isDirectTriggered = triggeredModbusIds.has(node.id);
    const hasNonDirectTrigger = nonDirectTriggerModbusIds.has(node.id);
    const isWriteFc = (node.data.functionCode ?? 3) === 6;

    if (isDirectTriggered) {
      if (hasNonDirectTrigger) {
        loop.push(
          `  if (modbusTriggerPending_${cleanId}) {`,
          `    modbusTriggerPending_${cleanId} = false;`
        );
        emitModbusRtuPollAndRoute(graph, node, "    ", loop);
        loop.push(`  }`);
      }
      continue;
    }

    if (hasNonDirectTrigger) {
      loop.push(
        `  if (modbusTriggerPending_${cleanId}) {`,
        `    modbusTriggerPending_${cleanId} = false;`
      );
      emitModbusRtuPollAndRoute(graph, node, "    ", loop);
      loop.push(`  }`);
    } else if (isWriteFc) {
      loop.push(
        `  if (modbusWritePending_${cleanId} || (now - lastModbusPoll_${cleanId} >= ${pollInterval}UL)) {`,
        `    modbusWritePending_${cleanId} = false;`,
        `    lastModbusPoll_${cleanId} = now;`
      );
      emitModbusRtuPollAndRoute(graph, node, "    ", loop);
      loop.push(`  }`);
    } else {
      loop.push(
        `  if (modbusTriggerPending_${cleanId} || (now - lastModbusPoll_${cleanId} >= ${pollInterval}UL)) {`,
        `    modbusTriggerPending_${cleanId} = false;`,
        `    lastModbusPoll_${cleanId} = now;`
      );
      emitModbusRtuPollAndRoute(graph, node, "    ", loop);
      loop.push(`  }`);
    }
  }

  // 3. LoRa P2P Packet Reception (rx, rssi, snr) & Triggered TX Dispatch
  for (const node of loraNodes) {
    const cleanId = sanitizeLoraId(node.id);
    loop.push(
      `  if (pollLoRaRx_${cleanId}()) {`,
      `    Serial.printf("[LORA] RX (%d dBm, SNR %.1f): %s\\n", loraRssi_${cleanId}, loraSnr_${cleanId}, loraRxBuf_${cleanId});`
    );
    const loraOutEdges = graph.edges.filter((e) => e.source === node.id);
    for (const edge of loraOutEdges) {
      const sig =
        edge.sourceHandle === "rssi"
          ? { kind: "float" as const, expr: `(float)loraRssi_${cleanId}` }
          : edge.sourceHandle === "snr"
            ? { kind: "float" as const, expr: `loraSnr_${cleanId}` }
            : { kind: "string" as const, expr: `loraRxBuf_${cleanId}`, stringExpr: `loraRxBuf_${cleanId}` };
      routeFromEdge(graph, edge, sig, "    ", loop, new Set([node.id]));
    }
    loop.push(
      `  }`,
      `  if (loraTxTriggerPending_${cleanId}) {`,
      `    loraTxTriggerPending_${cleanId} = false;`,
      `    sendLoRaPacket_${cleanId}(loraHasTxBuf_${cleanId} ? loraTxBuf_${cleanId} : "PING");`,
      `  }`
    );
  }

  // 4. TLS MQTT loop handling, trigger publish, & subscribed RX dispatch
  if (mqttTlsSec.loop.length > 0) {
    loop.push(...mqttTlsSec.loop);
  }
  for (const node of mqttTlsNodes) {
    const cleanId = sanitizeMqttTlsId(node.id);
    loop.push(
      `  if (mqttTlsTriggerPending_${cleanId}) {`,
      `    mqttTlsTriggerPending_${cleanId} = false;`,
      `    publishMqttTls_${cleanId}(mqttTlsHasPayload_${cleanId} ? mqttTlsLastPayload_${cleanId} : "{\\"trigger\\":true}");`,
      `  }`
    );
    if (graph.edges.some((e) => e.source === node.id)) {
      loop.push(
        `  if (mqttTlsRxPending_${cleanId}) {`,
        `    mqttTlsRxPending_${cleanId} = false;`,
        `    Serial.printf("[MQTT_TLS] RX payload -> %s\\n", mqttTlsRxBuf_${cleanId});`
      );
      routeDownstreamSignal(
        graph,
        node.id,
        { kind: "string", expr: `mqttTlsRxBuf_${cleanId}`, stringExpr: `mqttTlsRxBuf_${cleanId}` },
        "    ",
        loop,
        new Set(),
        "received"
      );
      loop.push(`  }`);
    }
  }

  return {
    headers: Array.from(headerSet),
    globals: [
      ...modbusSec.globals,
      ...loraSec.globals,
      ...otaSec.globals,
      ...mqttTlsSec.globals,
    ],
    setup: [
      ...modbusSec.setup,
      ...loraSec.setup,
      ...otaSec.setup,
      ...mqttTlsSec.setup,
    ],
    functions: [
      ...modbusSec.functions,
      ...loraSec.functions,
      ...otaSec.functions,
      ...mqttTlsSec.functions,
    ],
    loop,
  };
}
