import type { FlowGraph, FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { generateSpiSdSection, sanitizeSpiId } from "./spi_sd";
import { generateRtosTaskSection } from "./rtos_task";
import { generateModbusTcpSection, sanitizeModbusTcpId } from "./modbus_tcp";
import { parseModbusReadHandleIndex, resolveModbusRegisterMap } from "./modbus_register_map";
import { routeFromEdge } from "./signal_router";

export interface EnterpriseSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  rtosFunctions: string[];
  loop: string[];
}

function emitModbusTcpDataEdges(
  graph: FlowGraph,
  node: FlowNode,
  cleanId: string,
  indent: string,
  loop: string[]
): void {
  const dataEdges = graph.edges.filter(
    (e) => e.source === node.id && e.sourceHandle !== "connected"
  );
  const regMap = resolveModbusRegisterMap(node, graph);
  for (const edge of dataEdges) {
    const regIdx = parseModbusReadHandleIndex(edge.sourceHandle, regMap.effectiveRegCount);
    const sig =
      edge.sourceHandle === "registersJson"
        ? { kind: "string" as const, expr: `mbJson_${cleanId}`, stringExpr: `mbJson_${cleanId}` }
        : {
            kind: "float" as const,
            expr: `(float)mbRegisters_${cleanId}[${regIdx}]`,
            stringExpr: `mbJson_${cleanId}`,
          };
    routeFromEdge(graph, edge, sig, indent, loop, new Set([node.id]));
  }
}

export function generateEnterpriseSection(
  graph: FlowGraph,
  triggeredModbusTcpIds: Set<string> = new Set(),
  profileInput?: TargetProfile
): EnterpriseSection {
  const profile = profileInput ?? getTargetProfile(graph.targetId);
  const spiNodes = graph.nodes.filter((n) => n.type === "spi_device");
  const rtosNodes = profile.hasRtos ? graph.nodes.filter((n) => n.type === "rtos_task") : [];
  const modbusTcpNodes = graph.nodes.filter((n) => n.type === "modbus_tcp");

  const effectiveTriggeredIds = new Set<string>(triggeredModbusTcpIds);
  for (const node of modbusTcpNodes) {
    if (graph.edges.some((e) => e.target === node.id && e.targetHandle === "trigger")) {
      effectiveTriggeredIds.add(node.id);
    }
  }

  const spiSec = generateSpiSdSection(spiNodes, profile);
  const rtosSec = generateRtosTaskSection(rtosNodes, graph, profile);
  const modbusTcpSec = generateModbusTcpSection(modbusTcpNodes, effectiveTriggeredIds, profile, graph);

  const headerSet = new Set<string>([
    ...spiSec.headers,
    ...rtosSec.headers,
    ...modbusTcpSec.headers,
  ]);

  const loop: string[] = [];

  // 1. Modbus TCP client/server servicing & downstream signal routing
  for (const node of modbusTcpNodes) {
    const cleanId = sanitizeModbusTcpId(node.id);
    const isServer = node.data.modbusTcpMode === "server";
    const rawPoll = Number(node.data.pollIntervalMs ?? 1000);
    const pollInterval = Math.max(100, Number.isFinite(rawPoll) ? Math.round(rawPoll) : 1000);
    const isWriteFc = node.data.modbusFunction === 6 || node.data.modbusFunction === 16;
    const hasTriggerEdge = effectiveTriggeredIds.has(node.id);

    if (isServer) {
      loop.push(
        `  if (serviceModbusTcpServer_${cleanId}()) {`,
        `    Serial.printf("[MODBUS TCP] Server '${cleanId}' reg0=%u json=%s\\n", (unsigned int)mbRegisters_${cleanId}[0], mbJson_${cleanId});`
      );
      emitModbusTcpDataEdges(graph, node, cleanId, "    ", loop);
      loop.push(`  }`);
    } else if (hasTriggerEdge) {
      loop.push(
        `  if (mbTriggerPending_${cleanId}) {`,
        `    mbTriggerPending_${cleanId} = false;`,
        `    if (pollModbusTcp_${cleanId}()) {`,
        `      Serial.printf("[MODBUS TCP] Client '${cleanId}' reg0=%u json=%s\\n", (unsigned int)mbRegisters_${cleanId}[0], mbJson_${cleanId});`
      );
      emitModbusTcpDataEdges(graph, node, cleanId, "      ", loop);
      loop.push(`    }`, `  }`);
    } else if (isWriteFc) {
      loop.push(
        `  if (mbWritePending_${cleanId} || (now - lastModbusTcpPoll_${cleanId} >= ${pollInterval}UL)) {`,
        `    mbWritePending_${cleanId} = false;`,
        `    lastModbusTcpPoll_${cleanId} = now;`,
        `    if (pollModbusTcp_${cleanId}()) {`,
        `      Serial.printf("[MODBUS TCP] Client '${cleanId}' wrote reg0=%u json=%s\\n", (unsigned int)mbRegisters_${cleanId}[0], mbJson_${cleanId});`
      );
      emitModbusTcpDataEdges(graph, node, cleanId, "      ", loop);
      loop.push(`    }`, `  }`);
    } else {
      loop.push(
        `  if (mbTriggerPending_${cleanId} || (now - lastModbusTcpPoll_${cleanId} >= ${pollInterval}UL)) {`,
        `    mbTriggerPending_${cleanId} = false;`,
        `    lastModbusTcpPoll_${cleanId} = now;`,
        `    if (pollModbusTcp_${cleanId}()) {`,
        `      Serial.printf("[MODBUS TCP] Client '${cleanId}' read reg0=%u json=%s\\n", (unsigned int)mbRegisters_${cleanId}[0], mbJson_${cleanId});`
      );
      emitModbusTcpDataEdges(graph, node, cleanId, "      ", loop);
      loop.push(`    }`, `  }`);
    }

    const connectedEdges = graph.edges.filter(
      (e) => e.source === node.id && e.sourceHandle === "connected"
    );
    loop.push(
      `  if (!mbConnInit_${cleanId} || mbConnected_${cleanId} != mbPrevConnected_${cleanId}) {`,
      `    mbPrevConnected_${cleanId} = mbConnected_${cleanId};`,
      `    mbConnInit_${cleanId} = true;`
    );
    for (const edge of connectedEdges) {
      routeFromEdge(
        graph,
        edge,
        { kind: "bool", expr: `mbConnected_${cleanId}` },
        "    ",
        loop,
        new Set([node.id])
      );
    }
    loop.push(`  }`);
  }

  // 2. SPI SD Card trigger flush & status/bytesWritten output routing
  for (const node of spiNodes) {
    const cleanId = sanitizeSpiId(node.id);
    const statusEdges = graph.edges.filter(
      (e) => e.source === node.id && e.sourceHandle === "status"
    );
    const bytesEdges = graph.edges.filter(
      (e) => e.source === node.id && e.sourceHandle === "bytesWritten"
    );

    loop.push(
      `  if (sdTriggerPending_${cleanId}) {`,
      `    sdTriggerPending_${cleanId} = false;`,
      `    appendSdLog_${cleanId}(sdHasData_${cleanId} ? sdLastData_${cleanId} : "FLUSH");`,
      `  }`,
      `  if (sdStatusDirty_${cleanId}) {`,
      `    sdStatusDirty_${cleanId} = false;`
    );
    for (const edge of statusEdges) {
      routeFromEdge(
        graph,
        edge,
        { kind: "bool", expr: `sdReady_${cleanId}` },
        "    ",
        loop,
        new Set([node.id])
      );
    }
    loop.push(
      `  }`,
      `  if (sdBytesDirty_${cleanId}) {`,
      `    sdBytesDirty_${cleanId} = false;`
    );
    for (const edge of bytesEdges) {
      routeFromEdge(
        graph,
        edge,
        { kind: "float", expr: `(float)sdBytesWritten_${cleanId}` },
        "    ",
        loop,
        new Set([node.id])
      );
    }
    loop.push(`  }`);
  }

  loop.push(...spiSec.loop);

  return {
    headers: Array.from(headerSet),
    globals: [...spiSec.globals, ...rtosSec.globals, ...modbusTcpSec.globals],
    setup: [...spiSec.setup, ...modbusTcpSec.setup, ...rtosSec.setup],
    functions: [...spiSec.functions, ...modbusTcpSec.functions],
    rtosFunctions: [...rtosSec.functions],
    loop,
  };
}
