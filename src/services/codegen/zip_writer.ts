import type { GeneratedCode } from "./types";

const ALLOWED_ZIP_ENTRY_RE = /^[a-zA-Z0-9_-]+\.(h|hpp|ino|md)$/;
const ALLOWED_FOLDER_RE = /^[a-zA-Z0-9_-]+$/;
const RESERVED_WINDOWS_NAMES = new Set([
  "CON", "PRN", "AUX", "NUL",
  "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
  "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
]);

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function sanitizeZipEntryName(name: string): string {
  if (!name || name.includes("/") || name.includes("\\") || name.includes("..") || name.includes("\0")) {
    throw new Error(`Invalid archive entry filename: "${name}"`);
  }
  if (!ALLOWED_ZIP_ENTRY_RE.test(name)) {
    throw new Error(`Disallowed archive entry filename: "${name}"`);
  }
  const stem = name.slice(0, name.lastIndexOf(".")).toUpperCase();
  if (RESERVED_WINDOWS_NAMES.has(stem)) {
    throw new Error(`Reserved OS filename is not allowed in archive: "${name}"`);
  }
  return name;
}

function sanitizeFolderName(folderName: string): string {
  if (!ALLOWED_FOLDER_RE.test(folderName)) {
    throw new Error(`Invalid sketch folder name: "${folderName}"`);
  }
  if (RESERVED_WINDOWS_NAMES.has(folderName.toUpperCase())) {
    throw new Error(`Reserved OS folder name is not allowed: "${folderName}"`);
  }
  return folderName;
}

export interface ZipEntry {
  name: string;
  content: string | Uint8Array;
}

/**
 * Zero-dependency ZIP archive writer using uncompressed STORE (method 0) + CRC32.
 * Produces archives compatible with macOS Archive Utility, Windows Explorer, unzip, and Python zipfile.
 */
export function buildZipArchive(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1; // 2026-01-01 deterministic timestamp

  for (const entry of entries) {
    const slashIdx = entry.name.indexOf("/");
    let safePath: string;
    if (slashIdx > 0 && entry.name.indexOf("/", slashIdx + 1) === -1) {
      const folder = sanitizeFolderName(entry.name.slice(0, slashIdx));
      const file = sanitizeZipEntryName(entry.name.slice(slashIdx + 1));
      safePath = `${folder}/${file}`;
    } else {
      safePath = sanitizeZipEntryName(entry.name);
    }

    const nameBytes = encoder.encode(safePath);
    const dataBytes = typeof entry.content === "string" ? encoder.encode(entry.content) : entry.content;
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // method: STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // method: STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra length
    cv.setUint16(32, 0, true); // comment length
    cv.setUint16(34, 0, true); // disk start
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // local header offset
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return output;
}

export function buildSketchZip(
  generated: GeneratedCode,
  sketchFolderName = "embedded_flow_studio"
): Uint8Array {
  const folder = sanitizeFolderName(sketchFolderName);
  const seen = new Set<string>();
  const entries: ZipEntry[] = [];

  for (const file of generated.files) {
    const safeName = sanitizeZipEntryName(file.path);
    const key = safeName.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`Duplicate file name in sketch archive: "${safeName}"`);
    }
    seen.add(key);
    entries.push({ name: `${folder}/${safeName}`, content: file.content });
  }

  if (generated.instructions.trim().length > 0 && !seen.has("readme.md")) {
    entries.push({
      name: `${folder}/README.md`,
      content: `${generated.instructions.trimEnd()}\n`,
    });
  }

  return buildZipArchive(entries);
}
