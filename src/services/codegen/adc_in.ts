import type { FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";

export function sanitizeAdcId(id: string): string {
  return id.replace(/[^A-Za-z0-9_]/g, "_");
}

export function generateAdcSection(
  adcNodes: FlowNode[],
  profileInput?: TargetProfile
): {
  globals: string[];
  setup: string[];
  functions: string[];
} {
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];

  if (adcNodes.length === 0) {
    return { globals, setup, functions };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  const maxRawLiteral = `${profile.adcMaxRaw.toFixed(1)}f`;
  globals.push("// --- ADC Analog Input Peripherals ---");

  for (const node of adcNodes) {
    const cleanId = sanitizeAdcId(node.id);
    const pin = node.data.adcPin ?? node.data.pin ?? profile.defaultPins.adc;
    const attenStr = (node.data.attenuation ?? "11db").toLowerCase();
    let attenConst = "ADC_11db";
    if (attenStr === "0db") attenConst = "ADC_0db";
    else if (attenStr === "2.5db") attenConst = "ADC_2_5db";
    else if (attenStr === "6db") attenConst = "ADC_6db";

    const vref = typeof node.data.voltageRef === "number" ? node.data.voltageRef : 3.3;
    const samples = typeof node.data.samplesAvg === "number" && node.data.samplesAvg > 0 ? node.data.samplesAvg : 8;

    globals.push(`const int PIN_ADC_${cleanId} = ${pin};`);
    if (profile.isEsp8266) {
      setup.push(`  // ESP8266 A0 (Pin ${pin}): 10-bit SAR ADC (0-1023), no attenuation register`);
    } else if (profile.runtimeEngine === "generic_arduino") {
      setup.push(`  analogReadResolution(${profile.adcBits});`);
    } else {
      setup.push(`  analogSetPinAttenuation(PIN_ADC_${cleanId}, ${attenConst});`);
    }

    functions.push(
      `float readAdcVoltage_${cleanId}() {`,
      `  uint32_t sum = 0;`,
      `  const uint32_t SAMPLES = ${samples};`,
      `  for (uint32_t i = 0; i < SAMPLES; i++) {`,
      `    sum += analogRead(PIN_ADC_${cleanId});`,
      `  }`,
      `  float rawAvg = (float)sum / (float)SAMPLES;`,
      `  return (rawAvg / ${maxRawLiteral}) * ${vref.toFixed(2)}f;`,
      `}\n`,
      `uint16_t readAdcRaw_${cleanId}() {`,
      `  uint32_t sum = 0;`,
      `  const uint32_t SAMPLES = ${samples};`,
      `  for (uint32_t i = 0; i < SAMPLES; i++) {`,
      `    sum += analogRead(PIN_ADC_${cleanId});`,
      `  }`,
      `  return (uint16_t)(sum / SAMPLES);`,
      `}\n`
    );
  }

  return { globals, setup, functions };
}
