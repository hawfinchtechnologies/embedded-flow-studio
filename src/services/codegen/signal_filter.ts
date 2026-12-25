import type { FlowNode } from "../../types/graph";

export function sanitizeFilterId(id: string): string {
  return id.replace(/[^A-Za-z0-9_]/g, "_");
}

export function generateSignalFilterSection(filterNodes: FlowNode[]): {
  globals: string[];
  functions: string[];
} {
  const globals: string[] = [];
  const functions: string[] = [];

  if (filterNodes.length === 0) {
    return { globals, functions };
  }

  globals.push("// --- Digital Signal Conditioning Filters ---");

  for (const node of filterNodes) {
    const cleanId = sanitizeFilterId(node.id);
    const filterType = (node.data.filterType ?? "ema").toLowerCase();
    const alpha = typeof node.data.alpha === "number" && node.data.alpha > 0 && node.data.alpha <= 1 ? node.data.alpha : 0.2;
    const windowSize = typeof node.data.windowSize === "number" && node.data.windowSize >= 2 ? node.data.windowSize : 5;

    if (filterType === "sma") {
      globals.push(
        `#define SMA_SIZE_${cleanId} ${windowSize}`,
        `float smaBuf_${cleanId}[SMA_SIZE_${cleanId}] = {0.0f};`,
        `uint8_t smaIdx_${cleanId} = 0;`,
        `uint8_t smaCount_${cleanId} = 0;\n`
      );
      functions.push(
        `float updateFilter_${cleanId}(float input) {`,
        `  smaBuf_${cleanId}[smaIdx_${cleanId}] = input;`,
        `  smaIdx_${cleanId} = (smaIdx_${cleanId} + 1) % SMA_SIZE_${cleanId};`,
        `  if (smaCount_${cleanId} < SMA_SIZE_${cleanId}) smaCount_${cleanId}++;`,
        `  float sum = 0.0f;`,
        `  for (uint8_t i = 0; i < smaCount_${cleanId}; i++) sum += smaBuf_${cleanId}[i];`,
        `  return sum / (float)smaCount_${cleanId};`,
        `}\n`
      );
    } else if (filterType === "median") {
      globals.push(
        `#define MED_SIZE_${cleanId} ${windowSize}`,
        `float medBuf_${cleanId}[MED_SIZE_${cleanId}] = {0.0f};`,
        `uint8_t medIdx_${cleanId} = 0;`,
        `uint8_t medCount_${cleanId} = 0;\n`
      );
      functions.push(
        `float updateFilter_${cleanId}(float input) {`,
        `  medBuf_${cleanId}[medIdx_${cleanId}] = input;`,
        `  medIdx_${cleanId} = (medIdx_${cleanId} + 1) % MED_SIZE_${cleanId};`,
        `  if (medCount_${cleanId} < MED_SIZE_${cleanId}) medCount_${cleanId}++;`,
        `  float sorted[MED_SIZE_${cleanId}];`,
        `  memcpy(sorted, medBuf_${cleanId}, sizeof(float) * medCount_${cleanId});`,
        `  for (uint8_t i = 1; i < medCount_${cleanId}; i++) {`,
        `    float k = sorted[i]; int j = i - 1;`,
        `    while (j >= 0 && sorted[j] > k) { sorted[j + 1] = sorted[j]; j--; }`,
        `    sorted[j + 1] = k;`,
        `  }`,
        `  return sorted[medCount_${cleanId} / 2];`,
        `}\n`
      );
    } else {
      // Default: EMA
      globals.push(
        `float filterState_${cleanId} = 0.0f;`,
        `bool filterInit_${cleanId} = false;\n`
      );
      functions.push(
        `float updateFilter_${cleanId}(float input) {`,
        `  if (!filterInit_${cleanId}) {`,
        `    filterState_${cleanId} = input;`,
        `    filterInit_${cleanId} = true;`,
        `    return input;`,
        `  }`,
        `  filterState_${cleanId} = (${alpha.toFixed(4)}f * input) + (${(1 - alpha).toFixed(4)}f * filterState_${cleanId});`,
        `  return filterState_${cleanId};`,
        `}\n`
      );
    }
  }

  return { globals, functions };
}
