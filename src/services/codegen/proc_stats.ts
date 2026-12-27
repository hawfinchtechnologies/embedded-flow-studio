import type { FlowGraph } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { getMqttPubFuncName } from "./mqtt_ingress";
import { sanitizeEspNowId } from "./esp_now";
import { sanitizePowerId } from "./power";
import { routeDownstreamSignal } from "./signal_router";

export function sanitizeProcStatsId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateProcStatsLoop(
  graph: FlowGraph,
  hasActivePipelines: boolean,
  profileInput?: TargetProfile
): string[] {
  const profile = profileInput ?? getTargetProfile(graph.targetId);
  const lines: string[] = [];
  const statsNodes = graph.nodes.filter((n) => n.type === "proc_stats");
  const mqttPubNodes = graph.nodes.filter((n) => n.type === "mqtt_pub");
  const espNowNodes = graph.nodes.filter((n) => n.type === "esp_now");
  const powerNodes = graph.nodes.filter((n) => n.type === "deep_sleep");

  if (statsNodes.length > 0) {
    statsNodes.forEach((statsNode, idx) => {
      const cleanId = sanitizeProcStatsId(statsNode.id);
      const rawInterval = Number(statsNode.data.intervalMs ?? 2000);
      const intervalMs = Math.max(200, Number.isFinite(rawInterval) ? Math.round(rawInterval) : 2000);
      const includeTemp = profile.hasInternalTempSensor && statsNode.data.includeTemp !== false;
      const includeHeap = statsNode.data.includeHeap !== false;
      const includeUptime = statsNode.data.includeUptime !== false;

      const isGeneric = profile.runtimeEngine === "generic_arduino";
      const metricDecls: string[] = [];
      const fmtParts: string[] = profile.isEsp8266
        ? ['\\"chip\\":\\"ESP8266\\"', '\\"chip_id\\":\\"%06X\\"']
        : isGeneric
          ? [`\\"chip\\":\\"${profile.id.toUpperCase()}\\"`]
          : ['\\"chip\\":\\"%s\\"'];
      const fmtArgs: string[] = profile.isEsp8266
        ? ["(unsigned int)ESP.getChipId()"]
        : isGeneric
          ? []
          : ["ESP.getChipModel()"];

      if (includeTemp) {
        metricDecls.push(`float cpuTempC_${cleanId} = temperatureRead();`);
        fmtParts.push('\\"temp_c\\":%.2f');
        fmtArgs.push(`cpuTempC_${cleanId}`);
      }
      if (includeHeap) {
        if (isGeneric) {
          metricDecls.push(
            `#if defined(ARDUINO_ARCH_RP2040)\n    uint32_t freeHeap_${cleanId} = rp2040.getFreeHeap();\n#else\n    uint32_t freeHeap_${cleanId} = 0U;\n#endif`
          );
        } else {
          metricDecls.push(`uint32_t freeHeap_${cleanId} = ESP.getFreeHeap();`);
        }
        fmtParts.push('\\"free_heap\\":%u');
        fmtArgs.push(`freeHeap_${cleanId}`);
      }
      if (includeUptime) {
        if (isGeneric) {
          metricDecls.push(
            `uint32_t cpuFreqMHz_${cleanId} = (uint32_t)(F_CPU / 1000000UL);`,
            `uint32_t uptimeSec_${cleanId} = now / 1000;`
          );
        } else {
          metricDecls.push(
            `uint32_t cpuFreqMHz_${cleanId} = ESP.getCpuFreqMHz();`,
            `uint32_t uptimeSec_${cleanId} = now / 1000;`
          );
        }
        fmtParts.push('\\"cpu_mhz\\":%u,\\"uptime_s\\":%u');
        fmtArgs.push(`cpuFreqMHz_${cleanId}`, `uptimeSec_${cleanId}`);
      }

      const payloadVar = `statsPayload_${cleanId}`;
      lines.push(
        `  static unsigned long lastTelemetry_${cleanId} = 0;`,
        `  if (now - lastTelemetry_${cleanId} >= ${intervalMs}UL) {`,
        `    lastTelemetry_${cleanId} = now;`
      );
      if (metricDecls.length > 0) lines.push(`    ${metricDecls.join("\n    ")}`);
      const snprintfArgs = fmtArgs.length > 0 ? `, ${fmtArgs.join(", ")}` : "";
      lines.push(
        `    char ${payloadVar}[256];`,
        `    snprintf(${payloadVar}, sizeof(${payloadVar}), "{${fmtParts.join(",")}}"${snprintfArgs});`,
        `    Serial.printf("[TELEMETRY] Broadcast -> %s\\n", ${payloadVar});`
      );

      if (graph.edges.some((e) => e.source === statsNode.id)) {
        routeDownstreamSignal(
          graph,
          statsNode.id,
          { kind: "string", expr: payloadVar, stringExpr: payloadVar, nonNull: true },
          "    ",
          lines,
          new Set(),
          "stats"
        );
      } else {
        const unwired = mqttPubNodes.filter((m) => !graph.edges.some((e) => e.target === m.id));
        const fallbackPubs = unwired.length > 0 ? unwired : mqttPubNodes.slice(0, 1);
        for (const mPub of fallbackPubs) {
          lines.push(`    ${getMqttPubFuncName(mPub.id)}(${payloadVar});`);
        }
      }

      if (idx === 0) {
        for (const eNode of espNowNodes) {
          if ((eNode.data.espNowRole ?? "both") !== "receiver" && !graph.edges.some((e) => e.target === eNode.id)) {
            lines.push(`    sendEspNow_${sanitizeEspNowId(eNode.id)}(${payloadVar});`);
          }
        }
        for (const pNode of powerNodes) {
          if (!graph.edges.some((e) => e.target === pNode.id)) {
            lines.push(`    requestSleep_${sanitizePowerId(pNode.id)}();`);
          }
        }
      }
      lines.push("  }");
    });
    return lines;
  }

  if (mqttPubNodes.length > 0 && !hasActivePipelines) {
    lines.push(
      `  static unsigned long lastTelemetry = 0;`,
      `  if (now - lastTelemetry >= 2000UL) {`,
      `    lastTelemetry = now;`,
      ...(profile.isEsp8266
        ? [
            "    uint32_t freeHeap = ESP.getFreeHeap(); uint32_t cpuFreqMHz = ESP.getCpuFreqMHz(); uint32_t uptimeSec = now / 1000;",
            '    char payload[256]; snprintf(payload, sizeof(payload), "{\\"chip\\":\\"ESP8266\\",\\"chip_id\\":\\"%06X\\",\\"free_heap\\":%u,\\"cpu_mhz\\":%u,\\"uptime_s\\":%u}", (unsigned int)ESP.getChipId(), freeHeap, cpuFreqMHz, uptimeSec);',
          ]
        : [
            "    float cpuTempC = temperatureRead(); uint32_t freeHeap = ESP.getFreeHeap(); uint32_t cpuFreqMHz = ESP.getCpuFreqMHz(); uint32_t uptimeSec = now / 1000;",
            '    char payload[256]; snprintf(payload, sizeof(payload), "{\\"chip\\":\\"%s\\",\\"temp_c\\":%.2f,\\"free_heap\\":%u,\\"cpu_mhz\\":%u,\\"uptime_s\\":%u}", ESP.getChipModel(), cpuTempC, freeHeap, cpuFreqMHz, uptimeSec);',
          ]),
      '    Serial.printf("[TELEMETRY] Broadcast -> %s\\n", payload);',
      `    ${getMqttPubFuncName(mqttPubNodes[0].id)}(payload);`,
      "  }"
    );
  }
  return lines;
}
