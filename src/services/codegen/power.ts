import type { FlowGraph, FlowNode } from "../../types/graph";
import { generateEsp8266PowerSection } from "./esp8266_power";
import { getTargetProfile, type TargetProfile } from "./target_profile";

export interface PowerSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export interface PowerSectionOptions {
  hasMqtt?: boolean;
  hasProcStats?: boolean;
  profile?: TargetProfile;
}

export function sanitizePowerId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function buildWakeupReasonFn(isGpioWakeup: boolean): string[] {
  if (isGpioWakeup) {
    return [
      "void logWakeupReason() {",
      "  esp_sleep_wakeup_cause_t wakeup_reason = esp_sleep_get_wakeup_cause();",
      "  switch (wakeup_reason) {",
      '    case ESP_SLEEP_WAKEUP_GPIO:     Serial.println("[POWER] Wakeup caused by external GPIO signal"); break;',
      '    case ESP_SLEEP_WAKEUP_TIMER:    Serial.println("[POWER] Wakeup caused by timer expiration"); break;',
      '    default:                        Serial.printf("[POWER] Fresh Boot / Wakeup cause ID: %d\\n", (int)wakeup_reason); break;',
      "  }",
      "}\n",
    ];
  }
  return [
    "void logWakeupReason() {",
    "  esp_sleep_wakeup_cause_t wakeup_reason = esp_sleep_get_wakeup_cause();",
    "  switch (wakeup_reason) {",
    '    case ESP_SLEEP_WAKEUP_EXT0:     Serial.println("[POWER] Wakeup caused by external signal on RTC GPIO"); break;',
    '    case ESP_SLEEP_WAKEUP_EXT1:     Serial.println("[POWER] Wakeup caused by external signal on RTC_CNTL"); break;',
    '    case ESP_SLEEP_WAKEUP_TIMER:    Serial.println("[POWER] Wakeup caused by timer expiration"); break;',
    '    case ESP_SLEEP_WAKEUP_TOUCHPAD: Serial.println("[POWER] Wakeup caused by touchpad"); break;',
    '    case ESP_SLEEP_WAKEUP_ULP:      Serial.println("[POWER] Wakeup caused by ULP coprocessor"); break;',
    '    default:                        Serial.printf("[POWER] Fresh Boot / Wakeup cause ID: %d\\n", (int)wakeup_reason); break;',
    "  }",
    "}\n",
  ];
}

export function generatePowerSection(
  powerInput?: FlowNode | FlowNode[],
  graph?: FlowGraph,
  options?: PowerSectionOptions
): PowerSection {
  const powerNodes = Array.isArray(powerInput)
    ? powerInput
    : powerInput
      ? [powerInput]
      : [];

  if (powerNodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [], loop: [] };
  }

  const profile = options?.profile ?? getTargetProfile(graph?.targetId);
  if (profile.isEsp8266) {
    return generateEsp8266PowerSection(powerNodes, graph, options);
  }
  const isGpioWakeup = profile.sleepWakeApi === "gpio_wakeup";
  const maxWakePin = profile.wakePins.length > 0 ? Math.max(...profile.wakePins) : 21;

  const headers = ["#include <esp_sleep.h>"];
  const globals: string[] = [];
  const functions: string[] = buildWakeupReasonFn(isGpioWakeup);
  const setup = [
    "  // --- Power Management Diagnostics ---",
    "  logWakeupReason();",
  ];
  const loop: string[] = [];

  for (const node of powerNodes) {
    const cleanId = sanitizePowerId(node.id);
    const mode = node.data.sleepMode === "light" ? "light" : "deep";
    const rawSeconds = Number(node.data.sleepSeconds ?? 60);
    const seconds = Math.max(1, Number.isFinite(rawSeconds) ? Math.round(rawSeconds) : 60);
    const wakePin = node.data.wakePin;
    const wakeLevel = node.data.wakeLevel === "HIGH" ? "HIGH" : "LOW";
    const wakeLevelNum = wakeLevel === "HIGH" ? 1 : 0;

    globals.push(
      `// --- Power Optimization Configuration (${mode.toUpperCase()} SLEEP): ${cleanId} ---`,
      `const uint64_t SLEEP_DURATION_US_${cleanId} = ${seconds}ULL * 1000000ULL;`,
      `volatile bool sleepRequested_${cleanId} = false;`
    );

    if (wakePin !== undefined) {
      const parsedWake = Math.round(Number(wakePin));
      const safeWakePin = Number.isFinite(parsedWake)
        ? Math.max(0, Math.min(maxWakePin, parsedWake))
        : (profile.defaultPins.deepSleepWake ?? 0);
      if (isGpioWakeup) {
        const wakeModeConst = wakeLevel === "HIGH" ? "ESP_GPIO_WAKEUP_GPIO_HIGH" : "ESP_GPIO_WAKEUP_GPIO_LOW";
        globals.push(
          `const uint64_t WAKEUP_GPIO_MASK_${cleanId} = (1ULL << ${safeWakePin});`,
          `const esp_deepsleep_gpio_wake_up_mode_t WAKEUP_GPIO_MODE_${cleanId} = ${wakeModeConst};`
        );
      } else {
        globals.push(
          `const gpio_num_t WAKEUP_GPIO_PIN_${cleanId} = (gpio_num_t)${safeWakePin};`,
          `const int WAKEUP_PIN_LEVEL_${cleanId} = ${wakeLevelNum}; // Trigger on ${wakeLevel}`
        );
      }
    }

    functions.push(
      `void requestSleep_${cleanId}() {`,
      `  sleepRequested_${cleanId} = true;`,
      `}\n`,
      `void enterPowerSaveSleep_${cleanId}() {`,
      `  Serial.printf("[POWER] Arming wakeup timer: %llu seconds...\\n", (unsigned long long)(SLEEP_DURATION_US_${cleanId} / 1000000ULL));`,
      `  esp_sleep_enable_timer_wakeup(SLEEP_DURATION_US_${cleanId});`
    );

    if (wakePin !== undefined) {
      if (isGpioWakeup) {
        const parsedWake = Math.round(Number(wakePin));
        const safeWakePin = Number.isFinite(parsedWake)
          ? Math.max(0, Math.min(maxWakePin, parsedWake))
          : (profile.defaultPins.deepSleepWake ?? 0);
        functions.push(
          `  Serial.printf("[POWER] Arming deep-sleep GPIO wakeup on Pin %d (Trigger: %s)...\\n", ${safeWakePin}, "${wakeLevel}");`,
          `  esp_deep_sleep_enable_gpio_wakeup(WAKEUP_GPIO_MASK_${cleanId}, WAKEUP_GPIO_MODE_${cleanId});`
        );
      } else {
        functions.push(
          `  Serial.printf("[POWER] Arming external RTC GPIO wakeup on Pin %d (Trigger: %s)...\\n", (int)WAKEUP_GPIO_PIN_${cleanId}, "${wakeLevel}");`,
          `  esp_sleep_enable_ext0_wakeup(WAKEUP_GPIO_PIN_${cleanId}, WAKEUP_PIN_LEVEL_${cleanId});`
        );
      }
    }

    if (mode === "deep") {
      functions.push(
        `  Serial.println("[POWER] Entering Deep Sleep (~10uA current draw). ${profile.displayName} will reset on wake.");`,
        "  Serial.flush();",
        "  esp_deep_sleep_start();",
        "}\n"
      );
    } else {
      functions.push(
        '  Serial.println("[POWER] Entering Light Sleep (~1mA current draw). RAM retained.");',
        "  Serial.flush();",
        "  esp_light_sleep_start();",
        '  Serial.println("[POWER] Resumed execution from Light Sleep.");',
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
        `  // Power Management: Enter configured ${mode} sleep mode`,
        `  enterPowerSaveSleep_${cleanId}();`
      );
    }
  }

  return { headers, globals, setup, functions, loop };
}
