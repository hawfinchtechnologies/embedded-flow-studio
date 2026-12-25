import { escapeCString } from "./utils";

export function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function buildJsonDocAccessor(jsonKey: string): string {
  const trimmed = jsonKey.trim();
  if (!trimmed) return '["value"]';
  const parts = trimmed.split(".");
  return parts.map((part) => `[${JSON.stringify(part)}]`).join("");
}

export function generateJsonExtractSnippet(
  nodeId: string,
  jsonKey: string,
  inputExpr = "msgBuf",
  indent = "    "
): {
  lines: string[];
  floatVar: string;
  stringVar: string;
} {
  const safeId = sanitizeId(nodeId);
  const accessor = buildJsonDocAccessor(jsonKey);
  const floatVar = `val_${safeId}`;
  const stringVar = `raw_${safeId}`;

  const lines = [
    `${indent}StaticJsonDocument<256> doc_${safeId};`,
    `${indent}DeserializationError err_${safeId} = deserializeJson(doc_${safeId}, ${inputExpr});`,
    `${indent}if (err_${safeId}) {`,
    `${indent}  Serial.printf("[JSON] Extraction failed for '%s': %s\\n", "${escapeCString(nodeId)}", err_${safeId}.c_str());`,
    `${indent}} else {`,
    `${indent}  float ${floatVar} = doc_${safeId}${accessor}.as<float>();`,
    `${indent}  const char* ${stringVar} = doc_${safeId}${accessor}.as<const char*>();`,
    `${indent}  (void)${stringVar};`,
    `${indent}  Serial.printf("[JSON] '%s' ('%s') -> val: %.2f\\n", "${escapeCString(nodeId)}", "${escapeCString(jsonKey)}", ${floatVar});`,
  ];

  return { lines, floatVar, stringVar };
}

export function generateMathMapSnippet(
  nodeId: string,
  inputVar: string,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
  clamp: boolean,
  indent = "      "
): { lines: string[]; outVar: string } {
  const safeId = sanitizeId(nodeId);
  const outVar = `out_${safeId}`;
  const minVal = Math.min(outMin, outMax);
  const maxVal = Math.max(outMin, outMax);

  const lines = [
    `${indent}float span_${safeId} = (${inMax.toFixed(2)}f - ${inMin.toFixed(2)}f);`,
    `${indent}float raw_map_${safeId} = (span_${safeId} != 0.0f) ? ((${inputVar} - ${inMin.toFixed(2)}f) * (${outMax.toFixed(2)}f - ${outMin.toFixed(2)}f) / span_${safeId} + ${outMin.toFixed(2)}f) : 0.0f;`,
    clamp
      ? `${indent}float ${outVar} = constrain(raw_map_${safeId}, ${minVal.toFixed(2)}f, ${maxVal.toFixed(2)}f);`
      : `${indent}float ${outVar} = raw_map_${safeId};`,
    `${indent}Serial.printf("[MATH_MAP] '%s' (in: %.2f) -> out: %.2f\\n", "${escapeCString(nodeId)}", (float)(${inputVar}), ${outVar});`,
  ];

  return { lines, outVar };
}

export function generateThresholdSnippet(
  nodeId: string,
  inputVar: string,
  operator: string,
  threshold: number,
  indent = "      "
): { lines: string[]; condVar: string } {
  const safeId = sanitizeId(nodeId);
  const condVar = `cond_${safeId}`;
  const validOps = [">", "<", ">=", "<=", "==", "!="];
  const safeOp = validOps.includes(operator) ? operator : ">";

  const lines = [
    `${indent}bool ${condVar} = ((${inputVar}) ${safeOp} ${threshold.toFixed(2)}f);`,
    `${indent}Serial.printf("[THRESHOLD] '%s' (%.2f %s %.1f) -> %s\\n", "${escapeCString(nodeId)}", (float)(${inputVar}), "${escapeCString(safeOp)}", ${threshold.toFixed(2)}f, ${condVar} ? "HIGH" : "LOW");`,
  ];

  return { lines, condVar };
}
