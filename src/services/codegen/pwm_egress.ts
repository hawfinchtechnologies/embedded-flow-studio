import type { FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";

export function getPwmChanConst(nodeId: string): string {
  return `PWM_CHAN_${nodeId.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
}

export function getPwmPinConst(nodeId: string): string {
  return `PIN_PWM_${nodeId.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
}

export function getPwmWriteFuncName(nodeId: string): string {
  return `writePwm_${nodeId.replace(/[^a-zA-Z0-9_]/g, "_")}`;
}

export function generatePwmSection(
  pwmNodes: FlowNode[],
  profileInput?: TargetProfile
): {
  globals: string[];
  setup: string[];
  functions: string[];
} {
  if (pwmNodes.length === 0) {
    return { globals: [], setup: [], functions: [] };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  if (profile.isEsp8266 || profile.runtimeEngine === "generic_arduino") {
    const isGeneric = profile.runtimeEngine === "generic_arduino";
    const globals: string[] = [
      isGeneric
        ? "// --- Standard Arduino PWM Configuration ---"
        : "// --- ESP8266 Software PWM Configuration ---",
    ];
    const setup: string[] = [
      isGeneric
        ? "  // --- Standard Arduino PWM Initialization ---"
        : "  // --- ESP8266 Software PWM Initialization ---",
    ];
    const functions: string[] = [
      isGeneric
        ? "// --- Standard Arduino PWM Helpers ---"
        : "// --- ESP8266 Software PWM Helpers ---",
    ];

    pwmNodes.forEach((node) => {
      const pin = node.data.pin ?? profile.defaultPins.pwm;
      const freq = node.data.frequency ?? 1000;
      const res = node.data.resolution ?? (isGeneric ? 8 : 10);
      const initialDuty = node.data.initialDuty ?? 0;

      const pinConst = getPwmPinConst(node.id);
      const freqConst = `PWM_FREQ_${node.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
      const resConst = `PWM_RES_${node.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
      const writeFn = getPwmWriteFuncName(node.id);

      globals.push(
        `const int ${pinConst} = ${pin};`,
        `const int ${freqConst} = ${freq};`,
        `const int ${resConst} = ${res};`
      );
      functions.push(
        `void ${writeFn}(uint32_t duty) {`,
        `  analogWrite(${pinConst}, (int)duty);`,
        `}\n`
      );
      if (isGeneric) {
        setup.push(
          `  pinMode(${pinConst}, OUTPUT);`,
          `#if defined(ARDUINO_ARCH_RP2040)`,
          `  analogWriteFreq(${freqConst});`,
          `#elif defined(ARDUINO_ARCH_STM32)`,
          `  analogWriteFrequency(${freqConst});`,
          `#endif`,
          `  analogWriteResolution(${resConst});`,
          `  ${writeFn}(${initialDuty});`
        );
      } else {
        setup.push(
          `  pinMode(${pinConst}, OUTPUT);`,
          `  analogWriteFreq(${freqConst});`,
          `  analogWriteResolution(${resConst});`,
          `  ${writeFn}(${initialDuty});`
        );
      }
    });

    globals.push("");
    return { globals, setup, functions };
  }

  const maxCh = profile.ledcMaxChannels ?? 16;

  const globals: string[] = [
    "// --- Hardware PWM (LEDC) Channel Configuration ---",
  ];
  const setup: string[] = [
    "  // --- Hardware PWM (LEDC) Initialization ---",
  ];
  const functions: string[] = [
    "// --- Hardware PWM (LEDC) Core 2.x / 3.x Helpers ---",
  ];

  pwmNodes.forEach((node, idx) => {
    const pin = node.data.pin ?? profile.defaultPins.pwm;
    const rawChan = node.data.pwmChannel ?? idx;
    const chan = Math.max(0, Math.min(maxCh - 1, rawChan));
    const freq = node.data.frequency ?? 5000;
    const res = node.data.resolution ?? 8;
    const initialDuty = node.data.initialDuty ?? 0;

    const pinConst = getPwmPinConst(node.id);
    const chanConst = getPwmChanConst(node.id);
    const freqConst = `PWM_FREQ_${node.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
    const resConst = `PWM_RES_${node.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
    const writeFn = getPwmWriteFuncName(node.id);

    globals.push(
      `const int ${pinConst} = ${pin};`,
      `const int ${chanConst} = ${chan};`,
      `const int ${freqConst} = ${freq};`,
      `const int ${resConst} = ${res};`
    );

    functions.push(
      `void ${writeFn}(uint32_t duty) {`,
      `#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3`,
      `  (void)${chanConst};`,
      `  ledcWrite(${pinConst}, duty);`,
      `#else`,
      `  ledcWrite(${chanConst}, duty);`,
      `#endif`,
      `}\n`
    );

    setup.push(
      `#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3`,
      `  ledcAttach(${pinConst}, ${freqConst}, ${resConst});`,
      `#else`,
      `  ledcSetup(${chanConst}, ${freqConst}, ${resConst});`,
      `  ledcAttachPin(${pinConst}, ${chanConst});`,
      `#endif`,
      `  ${writeFn}(${initialDuty});`
    );
  });

  globals.push("");

  return { globals, setup, functions };
}
