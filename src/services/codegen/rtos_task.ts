import type { FlowGraph, FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString } from "./utils";
import { sanitizeI2cId } from "./i2c_sensor";
import { sanitizeModbusTcpId } from "./modbus_tcp";
import { sanitizeOtaId } from "./ota";
import { sanitizePowerId } from "./power";
import { sanitizeMqttTlsId } from "./mqtt_tls";
import { sanitizeLoraId } from "./lora";
import { sanitizeSpiId } from "./spi_sd";
import {
  emitAdcPipeline,
  emitModbusRtuPollAndRoute,
  routeFromEdge,
  routeI2cDownstream,
} from "./signal_router";

export interface RtosTaskSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export interface RtosTriggeredTargets {
  adcIds: Set<string>;
  i2cIds: Set<string>;
  modbusIds: Set<string>;
  modbusTcpIds: Set<string>;
}

export function sanitizeRtosId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function collectRtosTriggeredTargets(graph: FlowGraph): RtosTriggeredTargets {
  const adcIds = new Set<string>();
  const i2cIds = new Set<string>();
  const modbusIds = new Set<string>();
  const modbusTcpIds = new Set<string>();

  const rtosNodes = graph.nodes.filter((n) => n.type === "rtos_task");
  for (const rtos of rtosNodes) {
    const outEdges = graph.edges.filter(
      (e) => e.source === rtos.id && (!e.sourceHandle || e.sourceHandle === "tick")
    );
    for (const edge of outEdges) {
      const target = graph.nodes.find((n) => n.id === edge.target);
      if (!target) continue;
      if (target.type === "adc_in") adcIds.add(target.id);
      else if (target.type === "i2c_sensor") i2cIds.add(target.id);
      else if (target.type === "modbus_rtu") modbusIds.add(target.id);
      else if (target.type === "modbus_tcp") modbusTcpIds.add(target.id);
    }
  }

  return { adcIds, i2cIds, modbusIds, modbusTcpIds };
}

export function generateRtosTaskSection(
  nodes: FlowNode[],
  graph?: FlowGraph,
  profileInput?: TargetProfile
): RtosTaskSection {
  const headers: string[] = [];
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];
  const loop: string[] = [];

  if (nodes.length === 0) {
    return { headers, globals, setup, functions, loop };
  }

  const profile = profileInput ?? getTargetProfile(graph?.targetId);
  headers.push("#include <freertos/FreeRTOS.h>", "#include <freertos/task.h>");

  for (const node of nodes) {
    const cleanId = sanitizeRtosId(node.id);
    const coreId = profile.coreCount === 1 ? 0 : (node.data.coreId === 0 ? 0 : 1);
    const rawStack = Number(node.data.stackSize ?? 4096);
    const stackSize = Math.max(2048, Math.min(65536, Number.isFinite(rawStack) ? Math.round(rawStack) : 4096));
    const rawPrio = Number(node.data.priority ?? 1);
    const priority = Math.max(1, Math.min(24, Number.isFinite(rawPrio) ? Math.round(rawPrio) : 1));
    const taskName = escapeCString(String(node.data.taskName ?? `Task_${cleanId}`).slice(0, 16));
    const rawDelay = Number(node.data.taskDelayMs ?? 50);
    const delayMs = Math.max(1, Number.isFinite(rawDelay) ? Math.round(rawDelay) : 50);
    const hasEnableInput = Boolean(graph?.edges.some((e) => e.target === node.id));

    globals.push(
      `// --- FreeRTOS Pinned Task: ${cleanId} (Core ${coreId}, Prio ${priority}) ---`,
      `TaskHandle_t ${cleanId}_taskHandle = NULL;`,
      `volatile bool ${cleanId}_taskEnabled = ${hasEnableInput ? "false" : "true"};`,
      `volatile uint32_t ${cleanId}_tickCount = 0;`
    );

    const body: string[] = [
      `void ${cleanId}_taskLoop(void *pvParameters) {`,
      `  (void)pvParameters;`,
      `  for (;;) {`,
      `    if (${cleanId}_taskEnabled) {`,
      `      unsigned long now = millis();`,
      `      (void)now;`,
      `      ${cleanId}_tickCount = ${cleanId}_tickCount + 1;`,
    ];

    if (graph) {
      const tickEdges = graph.edges.filter(
        (e) => e.source === node.id && (!e.sourceHandle || e.sourceHandle === "tick")
      );
      for (const edge of tickEdges) {
        const target = graph.nodes.find((n) => n.id === edge.target);
        if (!target) continue;

        if (target.type === "adc_in") {
          body.push(`      {`);
          emitAdcPipeline(graph, target, "        ", body, new Set([node.id]));
          body.push(`      }`);
        } else if (target.type === "i2c_sensor") {
          const i2cId = sanitizeI2cId(target.id);
          body.push(`      if (pollI2cSensor_${i2cId}()) {`);
          routeI2cDownstream(graph, target, "        ", body);
          body.push(`      }`);
        } else if (target.type === "modbus_rtu") {
          emitModbusRtuPollAndRoute(graph, target, "      ", body, new Set([node.id]));
        } else if (target.type === "modbus_tcp") {
          body.push(`      triggerModbusTcp_${sanitizeModbusTcpId(target.id)}();`);
        } else if (target.type === "ota_update") {
          body.push(`      triggerOtaCheck_${sanitizeOtaId(target.id)}();`);
        } else if (target.type === "deep_sleep") {
          body.push(`      requestSleep_${sanitizePowerId(target.id)}();`);
        } else if (target.type === "mqtt_tls") {
          body.push(`      triggerMqttTlsPublish_${sanitizeMqttTlsId(target.id)}();`);
        } else if (target.type === "lora_p2p") {
          body.push(`      triggerLoRaTx_${sanitizeLoraId(target.id)}();`);
        } else if (target.type === "spi_device") {
          body.push(`      triggerSdFlush_${sanitizeSpiId(target.id)}();`);
        } else if (target.type === "gpio_out") {
          const pinVar = `PIN_${target.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
          body.push(`      digitalWrite(${pinVar}, !digitalRead(${pinVar}));`);
        } else {
          routeFromEdge(
            graph,
            edge,
            { kind: "bool", expr: "true" },
            "      ",
            body,
            new Set([node.id])
          );
        }
      }
    }

    body.push(
      `    }`,
      `    vTaskDelay(pdMS_TO_TICKS(${delayMs}));`,
      `  }`,
      `}\n`
    );
    functions.push(...body);

    setup.push(
      `  xTaskCreatePinnedToCore(`,
      `    ${cleanId}_taskLoop,`,
      `    "${taskName}",`,
      `    ${stackSize},`,
      `    NULL,`,
      `    ${priority},`,
      `    &${cleanId}_taskHandle,`,
      `    ${coreId}`,
      `  );`
    );
  }

  return { headers, globals, setup, functions, loop };
}
