import type { FlowGraph } from "../../types/graph";
import { sanitizeAdcId } from "./adc_in";
import { sanitizeTimerId } from "./timer";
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

export { emitAdcPipeline, emitModbusRtuPollAndRoute };

export interface SensorPipelineResult {
  loop: string[];
  triggeredAdcIds: Set<string>;
  triggeredI2cIds: Set<string>;
  triggeredModbusIds: Set<string>;
  triggeredModbusTcpIds: Set<string>;
}

export function generateSensorPipelineResult(
  graph: FlowGraph,
  _obfuscate = true,
  externalTriggeredAdcIds: Set<string> = new Set()
): SensorPipelineResult {
  const lines: string[] = [];
  const timerNodes = graph.nodes.filter((n) => n.type === "interval_timer");
  const adcNodes = graph.nodes.filter((n) => n.type === "adc_in");
  const triggeredAdcIds = new Set<string>(externalTriggeredAdcIds);
  const triggeredI2cIds = new Set<string>();
  const triggeredModbusIds = new Set<string>();
  const triggeredModbusTcpIds = new Set<string>();

  if (timerNodes.length === 0 && adcNodes.length === 0) {
    return { loop: lines, triggeredAdcIds, triggeredI2cIds, triggeredModbusIds, triggeredModbusTcpIds };
  }

  lines.push("  // --- Periodic Sensor Sampling & Telemetry Pipelines ---");

  for (const timer of timerNodes) {
    const cleanTimerId = sanitizeTimerId(timer.id);
    const trigEdges = graph.edges.filter(
      (e) => e.source === timer.id && (!e.sourceHandle || e.sourceHandle === "trigger")
    );

    lines.push(`  if (timerFired_${cleanTimerId}) {`);
    lines.push(`    timerFired_${cleanTimerId} = false;`);
    if (Boolean(timer.data.oneShot)) {
      lines.push(`    timerRunning_${cleanTimerId} = false;`);
    }

    for (const edge of trigEdges) {
      const targetNode = graph.nodes.find((n) => n.id === edge.target);
      if (!targetNode) continue;

      if (targetNode.type === "adc_in") {
        triggeredAdcIds.add(targetNode.id);
        emitAdcPipeline(graph, targetNode, "    ", lines, new Set([timer.id]));
      } else if (targetNode.type === "i2c_sensor") {
        triggeredI2cIds.add(targetNode.id);
        const cleanI2cId = sanitizeI2cId(targetNode.id);
        lines.push(`    if (pollI2cSensor_${cleanI2cId}()) {`);
        routeI2cDownstream(graph, targetNode, "      ", lines);
        lines.push(`    }`);
      } else if (targetNode.type === "modbus_rtu") {
        triggeredModbusIds.add(targetNode.id);
        emitModbusRtuPollAndRoute(graph, targetNode, "    ", lines, new Set([timer.id]));
      } else if (targetNode.type === "modbus_tcp") {
        triggeredModbusTcpIds.add(targetNode.id);
        lines.push(`    triggerModbusTcp_${sanitizeModbusTcpId(targetNode.id)}();`);
      } else if (targetNode.type === "ota_update") {
        lines.push(`    triggerOtaCheck_${sanitizeOtaId(targetNode.id)}();`);
      } else if (targetNode.type === "deep_sleep") {
        lines.push(`    requestSleep_${sanitizePowerId(targetNode.id)}();`);
      } else if (targetNode.type === "mqtt_tls") {
        lines.push(`    triggerMqttTlsPublish_${sanitizeMqttTlsId(targetNode.id)}();`);
      } else if (targetNode.type === "lora_p2p") {
        lines.push(`    triggerLoRaTx_${sanitizeLoraId(targetNode.id)}();`);
      } else if (targetNode.type === "spi_device") {
        lines.push(`    triggerSdFlush_${sanitizeSpiId(targetNode.id)}();`);
      } else if (targetNode.type === "gpio_out") {
        const pinVar = `PIN_${targetNode.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
        lines.push(`    digitalWrite(${pinVar}, !digitalRead(${pinVar}));`);
      } else {
        routeFromEdge(
          graph,
          edge,
          { kind: "bool", expr: "true" },
          "    ",
          lines,
          new Set([timer.id])
        );
      }
    }

    lines.push("  }\n");
  }

  // Handle autonomous ADCs that are NOT triggered by an interval_timer, rtos_task, or trigger input
  for (const adc of adcNodes) {
    if (triggeredAdcIds.has(adc.id)) continue;
    if (graph.edges.some((e) => e.target === adc.id)) continue;

    const cleanAdcId = sanitizeAdcId(adc.id);
    const intervalMs =
      typeof adc.data.intervalMs === "number" && adc.data.intervalMs > 0
        ? adc.data.intervalMs
        : 500;

    lines.push(`  static unsigned long lastAdcPoll_${cleanAdcId} = 0;`);
    lines.push(`  if (now - lastAdcPoll_${cleanAdcId} >= ${intervalMs}) {`);
    lines.push(`    lastAdcPoll_${cleanAdcId} = now;`);
    emitAdcPipeline(graph, adc, "    ", lines);
    lines.push("  }\n");
  }

  return { loop: lines, triggeredAdcIds, triggeredI2cIds, triggeredModbusIds, triggeredModbusTcpIds };
}

export function generateSensorPipelineLoop(
  graph: FlowGraph,
  obfuscate = true
): string[] {
  return generateSensorPipelineResult(graph, obfuscate).loop;
}
