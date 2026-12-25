import type { FlowNode } from "../../types/graph";

export function sanitizeRateId(id: string): string {
  return id.replace(/[^A-Za-z0-9_]/g, "_");
}

export function generateRateLimiterSection(rateNodes: FlowNode[]): {
  globals: string[];
  functions: string[];
} {
  const globals: string[] = [];
  const functions: string[] = [];

  if (rateNodes.length === 0) {
    return { globals, functions };
  }

  globals.push("// --- Rate Limiting & Hysteresis State Machines ---");

  for (const node of rateNodes) {
    const cleanId = sanitizeRateId(node.id);
    const mode = (node.data.mode ?? "rate").toLowerCase();

    if (mode === "hysteresis") {
      const upper = typeof node.data.upperThreshold === "number" ? node.data.upperThreshold : 2.5;
      const lower = typeof node.data.lowerThreshold === "number" ? node.data.lowerThreshold : 1.8;

      globals.push(`bool hystState_${cleanId} = false;\n`);
      functions.push(
        `bool updateHysteresis_${cleanId}(float inVal, float* outVal) {`,
        `  if (!hystState_${cleanId} && inVal >= ${upper.toFixed(3)}f) {`,
        `    hystState_${cleanId} = true;`,
        `    *outVal = 1.0f;`,
        `    return true;`,
        `  } else if (hystState_${cleanId} && inVal <= ${lower.toFixed(3)}f) {`,
        `    hystState_${cleanId} = false;`,
        `    *outVal = 0.0f;`,
        `    return true;`,
        `  }`,
        `  *outVal = hystState_${cleanId} ? 1.0f : 0.0f;`,
        `  return false;`,
        `}\n`
      );
    } else {
      const minIntervalMs = typeof node.data.minIntervalMs === "number" && node.data.minIntervalMs > 0
        ? node.data.minIntervalMs
        : 500;

      globals.push(`unsigned long lastRateEmit_${cleanId} = 0;\n`);
      functions.push(
        `bool checkRateLimit_${cleanId}(unsigned long now) {`,
        `  if (now - lastRateEmit_${cleanId} >= ${minIntervalMs} || lastRateEmit_${cleanId} == 0) {`,
        `    lastRateEmit_${cleanId} = now;`,
        `    return true;`,
        `  }`,
        `  return false;`,
        `}\n`
      );
    }
  }

  return { globals, functions };
}
