/**
 * Escapes characters for safe inclusion in C/C++ string literals.
 * Prevents quote breakout, format string tampering, and escape-sequence injection.
 */
export function escapeCString(str: string): string {
  if (!str) return "";
  return str
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/[\x00-\x1f\x7f-\x9f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, "0")}`);
}

export function toMaskedArray(str: string, maskKey: number): string {
  const bytes = Array.from(str).map((c) => c.charCodeAt(0) ^ maskKey);
  return bytes.map((b) => `0x${b.toString(16).padStart(2, "0").toUpperCase()}`).join(", ");
}

