import type { FlowNode } from "../../types/graph";
import { escapeCString } from "./utils";

export function sanitizeFormatId(id: string): string {
  return id.replace(/[^A-Za-z0-9_]/g, "_");
}

export function generateStringFormatSection(formatNodes: FlowNode[]): {
  globals: string[];
  functions: string[];
} {
  const globals: string[] = [];
  const functions: string[] = [];

  if (formatNodes.length === 0) {
    return { globals, functions };
  }

  globals.push("// --- String Formatting & Telemetry Payload Templates ---");

  for (const node of formatNodes) {
    const cleanId = sanitizeFormatId(node.id);
    const rawTemplate = node.data.template || '{"sensor_val":{{slot_0}}}';
    const inputCount = Math.max(1, Math.min(4, node.data.inputCount ?? 2));
    const precision =
      typeof node.data.precision === "number"
        ? Math.max(0, Math.min(6, node.data.precision))
        : 2;

    globals.push(`float fmtSlots_${cleanId}[${inputCount}] = {0};`);

    // Replace literal % with %%
    let fmtString = rawTemplate.replace(/%/g, "%%");

    // Identify slots referenced in order
    const argSlots: number[] = [];
    const slotRegex = /\{\{slot_(\d+)\}\}/g;
    let match: RegExpExecArray | null;

    while ((match = slotRegex.exec(rawTemplate)) !== null) {
      const slotIdx = parseInt(match[1], 10);
      argSlots.push(slotIdx);
    }

    // Replace {{slot_X}} with %.Pf
    fmtString = fmtString.replace(/\{\{slot_(\d+)\}\}/g, `%.${precision}f`);
    const escapedFmt = escapeCString(fmtString);

    // Build parameter list: float slot_0, float slot_1, ...
    const params = Array.from({ length: inputCount })
      .map((_, i) => `float slot_${i}`)
      .join(", ");

    // Build snprintf argument list matching template occurrences (clamp out-of-range slots to 0.0f)
    const args =
      argSlots.length > 0
        ? ", " +
          argSlots
            .map((s) => (s >= 0 && s < inputCount ? `slot_${s}` : "0.0f"))
            .join(", ")
        : "";

    const usedSlots = new Set(argSlots.filter((s) => s >= 0 && s < inputCount));
    const unusedGuards = Array.from({ length: inputCount })
      .map((_, i) => i)
      .filter((i) => !usedSlots.has(i))
      .map((i) => `  (void)slot_${i};`);

    functions.push(
      `void formatString_${cleanId}(char* outBuf, size_t bufSize, ${params}) {`,
      ...unusedGuards,
      `  snprintf(outBuf, bufSize, "${escapedFmt}"${args});`,
      `}\n`
    );
  }

  return { globals, functions };
}
