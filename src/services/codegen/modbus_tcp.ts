import type { FlowGraph, FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString } from "./utils";
import { appendModbusTcpServerNode } from "./modbus_tcp_server";
import { resolveModbusRegisterMap } from "./modbus_register_map";

export interface ModbusTcpSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export function sanitizeModbusTcpId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function clampInt(raw: unknown, fallback: number, minVal: number, maxVal: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(minVal, Math.min(maxVal, Math.round(num)));
}

export function generateModbusTcpSection(
  nodes: FlowNode[],
  triggeredIds: Set<string> = new Set(),
  profileInput?: TargetProfile,
  graph?: FlowGraph
): ModbusTcpSection {
  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [], loop: [] };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  const headerSet = new Set<string>([`#include ${profile.wifiHeader}`, "#include <WiFiClient.h>"]);
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];
  const loop: string[] = [];

  for (const node of nodes) {
    const cleanId = sanitizeModbusTcpId(node.id);
    const mode = node.data.modbusTcpMode === "server" ? "server" : "client";
    const serverIp = escapeCString(String(node.data.serverIp ?? "192.168.1.100"));
    const tcpPort = clampInt(node.data.tcpPort, 502, 1, 65535);
    const unitId = clampInt(node.data.unitId, 1, 1, 247);
    const regMap = resolveModbusRegisterMap(node, graph);
    const startAddr = regMap.startAddress;
    const regCount = regMap.effectiveRegCount;
    const rawFc = Number(node.data.modbusFunction ?? 3);
    const fc = rawFc === 6 || rawFc === 16 ? rawFc : 3;
    const jsonBufSize = regCount > 80 ? 768 : 512;
    const hasPerRegDirty = mode === "client" && fc === 6 && regCount > 1;

    globals.push(
      `// --- Modbus TCP (${mode.toUpperCase()}): ${cleanId} (Unit ${unitId}, FC${String(fc).padStart(2, "0")}) ---`
    );
    if (regMap.entries.length > 0) {
      globals.push(`// Register Map (Addr ${startAddr}..${startAddr + regCount - 1}):`);
      for (const entry of regMap.entries) {
        const safeLabel = entry.sourceLabel.replace(/[\r\n]+/g, " ");
        const safeSrc = entry.sourceNodeId.replace(/[\r\n]+/g, " ");
        globals.push(
          `//   mbRegisters_${cleanId}[${entry.regIndex}] (Addr ${entry.registerAddress}) <- ${safeLabel} (${safeSrc})`
        );
      }
    }
    globals.push(
      `bool mbConnected_${cleanId} = false;`,
      `bool mbPrevConnected_${cleanId} = false;`,
      `bool mbConnInit_${cleanId} = false;`,
      `uint16_t mbRegisters_${cleanId}[${regCount}] = {0};`,
      `char mbJson_${cleanId}[${jsonBufSize}] = "[]";`,
      ...(hasPerRegDirty ? [`bool mbRegDirty_${cleanId}[${regCount}] = {false};`] : []),
      `volatile bool mbWritePending_${cleanId} = false;`,
      `volatile bool mbTriggerPending_${cleanId} = false;`
    );

    functions.push(
      `void formatModbusTcpJson_${cleanId}() {`,
      `  size_t pos = 0;`,
      `  mbJson_${cleanId}[pos++] = '[';`,
      `  for (int i = 0; i < ${regCount}; i++) {`,
      `    if (pos >= sizeof(mbJson_${cleanId}) - 2) break;`,
      `    int n = snprintf(mbJson_${cleanId} + pos, sizeof(mbJson_${cleanId}) - pos, "%s%u", i > 0 ? "," : "", (unsigned int)mbRegisters_${cleanId}[i]);`,
      `    if (n <= 0) break;`,
      `    size_t rem = sizeof(mbJson_${cleanId}) - pos - 2;`,
      `    pos += ((size_t)n < rem) ? (size_t)n : rem;`,
      `  }`,
      `  mbJson_${cleanId}[pos++] = ']';`,
      `  mbJson_${cleanId}[pos] = '\\0';`,
      `}\n`,
      `void setModbusTcpWriteVal_${cleanId}(float val, uint16_t regIdx = 0) {`,
      `  if (regIdx >= ${regCount}U) return;`,
      `  if (val < 0.0f) val = 0.0f;`,
      `  if (val > 65535.0f) val = 65535.0f;`,
      `  mbRegisters_${cleanId}[regIdx] = (uint16_t)val;`,
      ...(hasPerRegDirty ? [`  mbRegDirty_${cleanId}[regIdx] = true;`] : []),
      `  mbWritePending_${cleanId} = true;`,
      `}\n`,
      `void triggerModbusTcp_${cleanId}() {`,
      `  mbTriggerPending_${cleanId} = true;`,
      `}\n`
    );

    if (mode === "server") {
      appendModbusTcpServerNode(
        { cleanId, tcpPort, unitId, startAddr, regCount },
        { headers: headerSet, globals, setup, functions }
      );
      continue;
    }

    globals.push(
      `WiFiClient mbClient_${cleanId};`,
      `uint16_t mbTransId_${cleanId} = 0;`
    );
    if (!triggeredIds.has(node.id)) {
      globals.push(`unsigned long lastModbusTcpPoll_${cleanId} = 0;`);
    }

    const fnBody: string[] = [
      `bool pollModbusTcp_${cleanId}() {`,
      `  if (WiFi.status() != WL_CONNECTED) {`,
      `    mbConnected_${cleanId} = false;`,
      `    return false;`,
      `  }`,
      `  if (!mbClient_${cleanId}.connected()) {`,
      `    mbConnected_${cleanId} = mbClient_${cleanId}.connect("${serverIp}", ${tcpPort});`,
      `    if (!mbConnected_${cleanId}) return false;`,
      `  } else {`,
      `    mbConnected_${cleanId} = true;`,
      `  }`,
    ];

    if (fc === 6 && regCount > 1) {
      fnBody.push(
        `  bool anyDirty = false;`,
        `  for (uint16_t i = 0; i < ${regCount}U; i++) {`,
        `    if (mbRegDirty_${cleanId}[i]) { anyDirty = true; break; }`,
        `  }`,
        `  bool allOk = true;`,
        `  for (uint16_t i = 0; i < ${regCount}U; i++) {`,
        `    if (anyDirty && !mbRegDirty_${cleanId}[i]) continue;`,
        `    while (mbClient_${cleanId}.available() > 0) { mbClient_${cleanId}.read(); }`,
        `    uint16_t tid = ++mbTransId_${cleanId};`,
        `    uint16_t regAddr = (uint16_t)(${startAddr}U + i);`,
        `    uint16_t wVal = mbRegisters_${cleanId}[i];`,
        `    uint8_t req[12] = {`,
        `      (uint8_t)(tid >> 8), (uint8_t)(tid & 0xFF), 0x00, 0x00, 0x00, 0x06,`,
        `      (uint8_t)${unitId}, 0x06,`,
        `      (uint8_t)(regAddr >> 8), (uint8_t)(regAddr & 0xFF),`,
        `      (uint8_t)(wVal >> 8), (uint8_t)(wVal & 0xFF)`,
        `    };`,
        `    mbClient_${cleanId}.write(req, 12);`,
        `    unsigned long start = millis();`,
        `    while (mbClient_${cleanId}.available() < 12 && millis() - start < 1000) { delay(2); }`,
        `    bool regOk = false;`,
        `    if (mbClient_${cleanId}.available() >= 12) {`,
        `      uint8_t resp[16];`,
        `      size_t len = mbClient_${cleanId}.readBytes(resp, 12);`,
        `      if (len >= 12 && resp[0] == req[0] && resp[1] == req[1] && resp[7] == 0x06) {`,
        `        mbRegDirty_${cleanId}[i] = false;`,
        `        regOk = true;`,
        `      }`,
        `    }`,
        `    if (!regOk) { allOk = false; }`,
        `  }`,
        `  if (allOk) {`,
        `    mbWritePending_${cleanId} = false;`,
        `    formatModbusTcpJson_${cleanId}();`,
        `    return true;`,
        `  }`,
        `  return false;`
      );
    } else if (fc === 6) {
      fnBody.push(
        `  while (mbClient_${cleanId}.available() > 0) { mbClient_${cleanId}.read(); }`,
        `  uint16_t tid = ++mbTransId_${cleanId};`,
        `  uint16_t wVal = mbRegisters_${cleanId}[0];`,
        `  uint8_t req[12] = {`,
        `    (uint8_t)(tid >> 8), (uint8_t)(tid & 0xFF), 0x00, 0x00, 0x00, 0x06,`,
        `    (uint8_t)${unitId}, 0x06,`,
        `    (uint8_t)(${startAddr} >> 8), (uint8_t)(${startAddr} & 0xFF),`,
        `    (uint8_t)(wVal >> 8), (uint8_t)(wVal & 0xFF)`,
        `  };`,
        `  mbClient_${cleanId}.write(req, 12);`,
        `  unsigned long start = millis();`,
        `  while (mbClient_${cleanId}.available() < 12 && millis() - start < 1000) { delay(2); }`,
        `  if (mbClient_${cleanId}.available() >= 12) {`,
        `    uint8_t resp[16];`,
        `    size_t len = mbClient_${cleanId}.readBytes(resp, 12);`,
        `    if (len >= 12 && resp[0] == req[0] && resp[1] == req[1] && resp[7] == 0x06) {`,
        `      mbWritePending_${cleanId} = false;`,
        `      formatModbusTcpJson_${cleanId}();`,
        `      return true;`,
        `    }`,
        `  }`,
        `  return false;`
      );
    } else if (fc === 16) {
      fnBody.push(
        `  while (mbClient_${cleanId}.available() > 0) { mbClient_${cleanId}.read(); }`,
        `  uint16_t tid = ++mbTransId_${cleanId};`,
        `  uint8_t req[13 + ${regCount} * 2];`,
        `  uint16_t pduLen = (uint16_t)(7 + ${regCount} * 2);`,
        `  req[0] = (uint8_t)(tid >> 8);`,
        `  req[1] = (uint8_t)(tid & 0xFF);`,
        `  req[2] = 0x00; req[3] = 0x00;`,
        `  req[4] = (uint8_t)(pduLen >> 8);`,
        `  req[5] = (uint8_t)(pduLen & 0xFF);`,
        `  req[6] = (uint8_t)${unitId};`,
        `  req[7] = 0x10;`,
        `  req[8] = (uint8_t)(${startAddr} >> 8);`,
        `  req[9] = (uint8_t)(${startAddr} & 0xFF);`,
        `  req[10] = (uint8_t)(${regCount} >> 8);`,
        `  req[11] = (uint8_t)(${regCount} & 0xFF);`,
        `  req[12] = (uint8_t)(${regCount} * 2);`,
        `  for (int i = 0; i < ${regCount}; i++) {`,
        `    req[13 + i * 2] = (uint8_t)(mbRegisters_${cleanId}[i] >> 8);`,
        `    req[14 + i * 2] = (uint8_t)(mbRegisters_${cleanId}[i] & 0xFF);`,
        `  }`,
        `  mbClient_${cleanId}.write(req, sizeof(req));`,
        `  unsigned long start = millis();`,
        `  while (mbClient_${cleanId}.available() < 12 && millis() - start < 1000) { delay(2); }`,
        `  if (mbClient_${cleanId}.available() >= 12) {`,
        `    uint8_t resp[16];`,
        `    size_t len = mbClient_${cleanId}.readBytes(resp, 12);`,
        `    if (len >= 12 && resp[0] == req[0] && resp[1] == req[1] && resp[7] == 0x10) {`,
        `      mbWritePending_${cleanId} = false;`,
        `      formatModbusTcpJson_${cleanId}();`,
        `      return true;`,
        `    }`,
        `  }`,
        `  return false;`
      );
    } else {
      fnBody.push(
        `  while (mbClient_${cleanId}.available() > 0) { mbClient_${cleanId}.read(); }`,
        `  uint16_t tid = ++mbTransId_${cleanId};`,
        `  uint8_t req[12] = {`,
        `    (uint8_t)(tid >> 8), (uint8_t)(tid & 0xFF), 0x00, 0x00, 0x00, 0x06,`,
        `    (uint8_t)${unitId}, 0x03,`,
        `    (uint8_t)(${startAddr} >> 8), (uint8_t)(${startAddr} & 0xFF),`,
        `    (uint8_t)(${regCount} >> 8), (uint8_t)(${regCount} & 0xFF)`,
        `  };`,
        `  mbClient_${cleanId}.write(req, 12);`,
        `  unsigned long start = millis();`,
        `  while (mbClient_${cleanId}.available() < 9 && millis() - start < 1000) { delay(2); }`,
        `  if (mbClient_${cleanId}.available() >= 9) {`,
        `    uint8_t resp[264];`,
        `    size_t avail = (size_t)mbClient_${cleanId}.available();`,
        `    size_t toRead = avail < sizeof(resp) ? avail : sizeof(resp);`,
        `    size_t len = mbClient_${cleanId}.readBytes(resp, toRead);`,
        `    if (len >= 9 && resp[0] == req[0] && resp[1] == req[1] && resp[7] == 0x03) {`,
        `      uint8_t byteCount = resp[8];`,
        `      if (len >= (size_t)(9 + byteCount)) {`,
        `        for (int i = 0; i < (int)(byteCount / 2) && i < ${regCount}; i++) {`,
        `          mbRegisters_${cleanId}[i] = (uint16_t)((resp[9 + i * 2] << 8) | resp[10 + i * 2]);`,
        `        }`,
        `        formatModbusTcpJson_${cleanId}();`,
        `        return true;`,
        `      }`,
        `    }`,
        `  }`,
        `  return false;`
      );
    }

    fnBody.push(`}\n`);
    functions.push(...fnBody);
  }

  return {
    headers: Array.from(headerSet),
    globals,
    setup,
    functions,
    loop,
  };
}
