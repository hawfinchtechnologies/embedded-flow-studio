import type { FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";

export function sanitizeTimerId(id: string): string {
  return id.replace(/[^A-Za-z0-9_]/g, "_");
}

export function generateTimerSection(
  timerNodes: FlowNode[],
  profileInput?: TargetProfile
): {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
} {
  const headers: string[] = [];
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];
  const loop: string[] = [];

  if (timerNodes.length === 0) {
    return { headers, globals, setup, functions, loop };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  if (profile.isEsp8266 || !profile.hasRtos) {
    globals.push(
      profile.isEsp8266
        ? "// --- ESP8266 Non-Blocking Software Timers (millis) ---"
        : "// --- Non-Blocking Software Timers (millis) ---"
    );
    for (const node of timerNodes) {
      const cleanId = sanitizeTimerId(node.id);
      const intervalMs =
        typeof node.data.intervalMs === "number" && node.data.intervalMs > 0
          ? node.data.intervalMs
          : 1000;
      const oneShot = Boolean(node.data.oneShot);
      const startOnBoot = node.data.startOnBoot !== false;

      globals.push(
        `unsigned long timerLastMs_${cleanId} = 0;`,
        `volatile bool timerFired_${cleanId} = false;`,
        `bool timerRunning_${cleanId} = ${startOnBoot ? "true" : "false"};\n`
      );
      functions.push(
        `void setTimerEnabled_${cleanId}(bool enabled) {`,
        `  if (enabled && !timerRunning_${cleanId}) {`,
        `    timerLastMs_${cleanId} = millis();`,
        `    timerRunning_${cleanId} = true;`,
        `  } else if (!enabled && timerRunning_${cleanId}) {`,
        `    timerFired_${cleanId} = false;`,
        `    timerRunning_${cleanId} = false;`,
        `  }`,
        `}\n`,
        `void updateTimer_${cleanId}(unsigned long now) {`,
        `  if (!timerRunning_${cleanId}) return;`,
        `  if (now - timerLastMs_${cleanId} >= ${intervalMs}UL) {`,
        `    timerLastMs_${cleanId} = now;`,
        `    timerFired_${cleanId} = true;`,
        ...(oneShot ? [`    timerRunning_${cleanId} = false;`] : []),
        `  }`,
        `}\n`
      );
      setup.push(`  timerLastMs_${cleanId} = millis();`);
      loop.push(`  updateTimer_${cleanId}(now);`);
    }
    return { headers, globals, setup, functions, loop };
  }

  headers.push("#include <freertos/FreeRTOS.h>", "#include <freertos/timers.h>");
  globals.push("// --- FreeRTOS Software Timers ---");

  for (const node of timerNodes) {
    const cleanId = sanitizeTimerId(node.id);
    const intervalMs =
      typeof node.data.intervalMs === "number" && node.data.intervalMs > 0
        ? node.data.intervalMs
        : 1000;
    const oneShot = Boolean(node.data.oneShot);
    const startOnBoot = node.data.startOnBoot !== false;

    globals.push(
      `TimerHandle_t timerHandle_${cleanId} = NULL;`,
      `volatile bool timerFired_${cleanId} = false;`,
      `bool timerRunning_${cleanId} = ${startOnBoot ? "true" : "false"};\n`,
      `void IRAM_ATTR onTimerExpiry_${cleanId}(TimerHandle_t xTimer) {`,
      `  (void)xTimer;`,
      `  timerFired_${cleanId} = true;`,
      `}\n`
    );

    functions.push(
      `void setTimerEnabled_${cleanId}(bool enabled) {`,
      `  if (timerHandle_${cleanId} == NULL) return;`,
      `  if (enabled && !timerRunning_${cleanId}) {`,
      `    xTimerStart(timerHandle_${cleanId}, 0);`,
      `    timerRunning_${cleanId} = true;`,
      `  } else if (!enabled && timerRunning_${cleanId}) {`,
      `    xTimerStop(timerHandle_${cleanId}, 0);`,
      `    timerFired_${cleanId} = false;`,
      `    timerRunning_${cleanId} = false;`,
      `  }`,
      `}\n`
    );

    setup.push(
      `  timerHandle_${cleanId} = xTimerCreate(`,
      `    "Tmr_${cleanId}",`,
      `    pdMS_TO_TICKS(${intervalMs}),`,
      `    ${oneShot ? "pdFALSE" : "pdTRUE"},`,
      `    (void*)0,`,
      `    onTimerExpiry_${cleanId}`,
      `  );`,
      `  if (timerHandle_${cleanId} != NULL) {`,
      startOnBoot
        ? `    xTimerStart(timerHandle_${cleanId}, 0);`
        : `    // Waiting for enable signal to start`,
      `  }`
    );
  }

  return { headers, globals, setup, functions, loop };
}
