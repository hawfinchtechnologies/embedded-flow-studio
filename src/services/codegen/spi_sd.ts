import type { FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString } from "./utils";

export interface SpiSdSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export function sanitizeSpiId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateSpiSdSection(
  nodes: FlowNode[],
  profileInput?: TargetProfile
): SpiSdSection {
  const headers: string[] = [];
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];
  const loop: string[] = [];

  if (nodes.length === 0) {
    return { headers, globals, setup, functions, loop };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  if (profile.runtimeEngine === "generic_arduino") {
    headers.push("#include <SPI.h>", "#include <SD.h>");
  } else {
    headers.push("#include <SPI.h>", "#include <SD.h>", "#include <FS.h>");
  }

  for (const node of nodes) {
    const cleanId = sanitizeSpiId(node.id);
    const defaultCs = profile.defaultPins.spiCs;
    const rawCs = Number(node.data.spiCsPin ?? defaultCs);
    const csPin = Number.isFinite(rawCs) ? Math.max(0, Math.min(48, Math.round(rawCs))) : defaultCs;
    const clkPin = node.data.spiClkPin ?? profile.defaultPins.spiClk;
    const misoPin = node.data.spiMisoPin ?? profile.defaultPins.spiMiso;
    const mosiPin = node.data.spiMosiPin ?? profile.defaultPins.spiMosi;
    const safeFileName = escapeCString(node.data.sdFileName ?? "/datalog.txt");
    const rawMaxKb = Number(node.data.maxFileSizeKb ?? 512);
    const maxSizeKb = Math.max(
      1,
      Math.min(1048576, Number.isFinite(rawMaxKb) ? Math.round(rawMaxKb) : 512)
    );
    const prependTs = node.data.prependTimestamp ?? true;

    globals.push(
      `const int SPI_CS_${cleanId} = ${csPin};`,
      `bool sdReady_${cleanId} = false;`,
      `unsigned long sdBytesWritten_${cleanId} = 0;`,
      `char sdLastData_${cleanId}[256] = "";`,
      `bool sdHasData_${cleanId} = false;`,
      `volatile bool sdTriggerPending_${cleanId} = false;`,
      `bool sdStatusDirty_${cleanId} = true;`,
      `bool sdBytesDirty_${cleanId} = false;`
    );

    setup.push(
      profile.isEsp8266
        ? `  SPI.begin(); // Fixed ESP8266 HSPI (MISO=12, MOSI=13, SCK=14)`
        : profile.runtimeEngine === "generic_arduino"
          ? `  SPI.begin();`
          : `  SPI.begin(${clkPin}, ${misoPin}, ${mosiPin}, SPI_CS_${cleanId});`,
      `  if (!SD.begin(SPI_CS_${cleanId})) {`,
      `    Serial.println("[SD] Mount failed on CS pin ${csPin}!");`,
      `    sdReady_${cleanId} = false;`,
      `  } else {`,
      `    sdReady_${cleanId} = true;`,
      `    Serial.println("[SD] SD Card initialized and mounted successfully.");`,
      `  }`
    );

    const useLegacyWrite = profile.isEsp8266 || profile.runtimeEngine === "generic_arduino";
    const appendMode = useLegacyWrite ? "FILE_WRITE" : "FILE_APPEND";
    const rotateLines =
      profile.id === "stm32f401"
        ? [`      SD.remove("${safeFileName}");`]
        : [
            ...(useLegacyWrite ? [`      if (SD.exists("${safeFileName}.old")) { SD.remove("${safeFileName}.old"); }`] : []),
            `      SD.rename("${safeFileName}", "${safeFileName}.old");`,
          ];
    functions.push(
      `void cacheSdData_${cleanId}(const char* payload) {`,
      `  if (!payload) return;`,
      `  strncpy(sdLastData_${cleanId}, payload, sizeof(sdLastData_${cleanId}) - 1);`,
      `  sdLastData_${cleanId}[sizeof(sdLastData_${cleanId}) - 1] = '\\0';`,
      `  sdHasData_${cleanId} = true;`,
      `}`,
      ``,
      `void triggerSdFlush_${cleanId}() {`,
      `  sdTriggerPending_${cleanId} = true;`,
      `}`,
      ``,
      `void appendSdLog_${cleanId}(const char* payload) {`,
      `  if (!sdReady_${cleanId} || payload == NULL) return;`,
      `  File f = SD.open("${safeFileName}", ${appendMode});`,
      `  if (f) {`,
      `    if (f.size() >= ${maxSizeKb}UL * 1024UL) {`,
      `      f.close();`,
      ...rotateLines,
      `      f = SD.open("${safeFileName}", FILE_WRITE);`,
      `    }`,
      `    if (f) {`,
      ...(prependTs
        ? profile.runtimeEngine === "generic_arduino"
          ? [
              `      f.print("[");`,
              `      f.print(millis());`,
              `      f.print("] ");`,
              `      f.println(payload);`,
            ]
          : [`      f.printf("[%lu] %s\\n", millis(), payload);`]
        : [`      f.println(payload);`]),
      `      sdBytesWritten_${cleanId} += (unsigned long)strlen(payload);`,
      `      sdBytesDirty_${cleanId} = true;`,
      `      f.close();`,
      `    }`,
      `  } else {`,
      `    sdReady_${cleanId} = false;`,
      `    sdStatusDirty_${cleanId} = true;`,
      `    Serial.println("[SD] Error opening log file for append!");`,
      `  }`,
      `}\n`
    );
  }

  return { headers, globals, setup, functions, loop };
}
