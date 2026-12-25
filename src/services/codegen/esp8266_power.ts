import type { FlowGraph, FlowNode } from "../../types/graph";
import type { PowerSection, PowerSectionOptions } from "./power";

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateEsp8266PowerSection(
  powerNodes: FlowNode[],
  graph?: FlowGraph,
  options?: PowerSectionOptions
): PowerSection {
  if (powerNodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [], loop: [] };
  }

  const hasLightSleep = powerNodes.some((n) => n.data.sleepMode === "light");
  const headers: string[] = hasLightSleep ? ["#include <ESP8266WiFi.h>"] : [];
  const globals: string[] = [];
  const functions: string[] = [
    "void logWakeupReason() {",
    '  Serial.printf("[POWER] ESP8266 Reset / Wakeup reason: %s\\n", ESP.getResetReason().c_str());',
    "}\n",
  ];
  const setup: string[] = [
    "  // --- ESP8266 Power Management Diagnostics (GPIO16 / D0 -> RST for Deep Sleep wake) ---",
    "  logWakeupReason();",
  ];
  const loop: string[] = [];

  for (const node of powerNodes) {
    const cleanId = sanitizeId(node.id);
    const mode = node.data.sleepMode === "light" ? "light" : "deep";
    const rawSeconds = Number(node.data.sleepSeconds ?? 60);
    const seconds = Math.max(1, Number.isFinite(rawSeconds) ? Math.round(rawSeconds) : 60);

    globals.push(
      `// --- ESP8266 Power Optimization (${mode.toUpperCase()} SLEEP): ${cleanId} ---`,
      "// Wiring note: Bridge GPIO16 (D0) -> RST on ESP8266 for timed deep-sleep wake.",
      `const uint64_t SLEEP_DURATION_US_${cleanId} = ${seconds}ULL * 1000000ULL;`,
      `volatile bool sleepRequested_${cleanId} = false;`
    );

    functions.push(
      `void requestSleep_${cleanId}() {`,
      `  sleepRequested_${cleanId} = true;`,
      `}\n`,
      `void enterPowerSaveSleep_${cleanId}() {`
    );

    if (mode === "deep") {
      functions.push(
        `  uint64_t maxSleepUs = ESP.deepSleepMax();`,
        `  uint64_t targetSleepUs = (SLEEP_DURATION_US_${cleanId} > maxSleepUs) ? maxSleepUs : SLEEP_DURATION_US_${cleanId};`,
        `  Serial.printf("[POWER] Entering ESP8266 Deep Sleep for %llu us (ensure GPIO16/D0 -> RST jumper).\\n", (unsigned long long)targetSleepUs);`,
        "  Serial.flush();",
        "  ESP.deepSleep(targetSleepUs);",
        "}\n"
      );
    } else {
      functions.push(
        `  unsigned long sleepMs = (unsigned long)(SLEEP_DURATION_US_${cleanId} / 1000ULL);`,
        `  Serial.printf("[POWER] Entering ESP8266 timed modem/light sleep for %lu ms...\\n", sleepMs);`,
        "  Serial.flush();",
        "  WiFi.forceSleepBegin();",
        "  delay(sleepMs);",
        "  WiFi.forceSleepWake();",
        '  Serial.println("[POWER] Resumed execution from ESP8266 timed sleep.");',
        "}\n"
      );
    }

    const hasIncoming = Boolean(graph?.edges.some((e) => e.target === node.id));
    if (hasIncoming || options?.hasProcStats) {
      loop.push(
        `  if (sleepRequested_${cleanId}) {`,
        `    sleepRequested_${cleanId} = false;`
      );
      if (options?.hasMqtt) {
        loop.push("    mqttClient.loop();", "    delay(50);");
      }
      loop.push(`    enterPowerSaveSleep_${cleanId}();`, "  }");
    } else {
      if (options?.hasMqtt) {
        loop.push("  mqttClient.loop();", "  delay(50);");
      }
      loop.push(
        `  // ESP8266 Power Management: Enter configured ${mode} sleep mode`,
        `  enterPowerSaveSleep_${cleanId}();`
      );
    }
  }

  return { headers, globals, setup, functions, loop };
}
