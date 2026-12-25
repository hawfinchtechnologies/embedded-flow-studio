export interface ModbusTcpServerNodeParams {
  cleanId: string;
  tcpPort: number;
  unitId: number;
  startAddr: number;
  regCount: number;
}

export interface ModbusTcpServerBuilders {
  headers: Set<string>;
  globals: string[];
  setup: string[];
  functions: string[];
}

export function appendModbusTcpServerNode(
  params: ModbusTcpServerNodeParams,
  builders: ModbusTcpServerBuilders
): void {
  const { cleanId, tcpPort, unitId, startAddr, regCount } = params;
  const addrLowerCheck = startAddr > 0 ? `addr >= ${startAddr}U && ` : "";
  const addrOffset = startAddr > 0 ? `(addr - ${startAddr}U)` : "addr";

  builders.headers.add("#include <WiFiServer.h>");

  builders.globals.push(
    `WiFiServer mbServer_${cleanId}(${tcpPort});`,
    `WiFiClient mbSrvClient_${cleanId};`
  );

  builders.setup.push(
    `  mbServer_${cleanId}.begin();`,
    `  formatModbusTcpJson_${cleanId}();`,
    `  Serial.printf("[MODBUS TCP] Server '%s' listening on port %d (Unit %d, Addr %d..%d)\\n", "${cleanId}", ${tcpPort}, ${unitId}, ${startAddr}, ${startAddr + regCount - 1});`
  );

  builders.functions.push(
    `void sendModbusTcpException_${cleanId}(uint8_t tidHi, uint8_t tidLo, uint8_t unit, uint8_t func, uint8_t exCode) {`,
    `  uint8_t errResp[9] = { tidHi, tidLo, 0x00, 0x00, 0x00, 0x03, unit, (uint8_t)(func | 0x80), exCode };`,
    `  mbSrvClient_${cleanId}.write(errResp, 9);`,
    `}\n`,
    `bool serviceModbusTcpServer_${cleanId}() {`,
    `  bool updated = false;`,
    `  if (mbWritePending_${cleanId}) {`,
    `    mbWritePending_${cleanId} = false;`,
    `    formatModbusTcpJson_${cleanId}();`,
    `    updated = true;`,
    `  }`,
    `  if (!mbSrvClient_${cleanId} || !mbSrvClient_${cleanId}.connected()) {`,
    `#if defined(ESP8266) || (defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3)`,
    `    WiFiClient incoming = mbServer_${cleanId}.accept();`,
    `#else`,
    `    WiFiClient incoming = mbServer_${cleanId}.available();`,
    `#endif`,
    `    if (incoming) {`,
    `      mbSrvClient_${cleanId} = incoming;`,
    `      Serial.printf("[MODBUS TCP] Server '%s' accepted client\\n", "${cleanId}");`,
    `    }`,
    `  }`,
    `  mbConnected_${cleanId} = (bool)(mbSrvClient_${cleanId} && mbSrvClient_${cleanId}.connected());`,
    `  if (mbConnected_${cleanId} && mbSrvClient_${cleanId}.available() >= 12) {`,
    `    uint8_t req[264];`,
    `    size_t avail = (size_t)mbSrvClient_${cleanId}.available();`,
    `    size_t toRead = avail < sizeof(req) ? avail : sizeof(req);`,
    `    size_t len = mbSrvClient_${cleanId}.readBytes(req, toRead);`,
    `    if (len >= 12) {`,
    `      uint16_t protoId = (uint16_t)((req[2] << 8) | req[3]);`,
    `      uint8_t unit = req[6];`,
    `      uint8_t func = req[7];`,
    `      if (protoId == 0 && (unit == ${unitId} || unit == 0 || unit == 0xFF)) {`,
    `        uint16_t addr = (uint16_t)((req[8] << 8) | req[9]);`,
    `        uint16_t valOrQty = (uint16_t)((req[10] << 8) | req[11]);`,
    `        if (func == 0x03) {`,
    `          if (valOrQty >= 1 && valOrQty <= ${regCount} && ${addrLowerCheck}(uint32_t)${addrOffset} + valOrQty <= ${regCount}U) {`,
    `            uint8_t resp[264];`,
    `            uint16_t byteCount = (uint16_t)(valOrQty * 2);`,
    `            uint16_t pduLen = (uint16_t)(3 + byteCount);`,
    `            resp[0] = req[0]; resp[1] = req[1];`,
    `            resp[2] = 0x00;   resp[3] = 0x00;`,
    `            resp[4] = (uint8_t)(pduLen >> 8);`,
    `            resp[5] = (uint8_t)(pduLen & 0xFF);`,
    `            resp[6] = unit;`,
    `            resp[7] = 0x03;`,
    `            resp[8] = (uint8_t)byteCount;`,
    `            for (uint16_t i = 0; i < valOrQty; i++) {`,
    `              uint16_t r = mbRegisters_${cleanId}[${addrOffset} + i];`,
    `              resp[9 + i * 2] = (uint8_t)(r >> 8);`,
    `              resp[10 + i * 2] = (uint8_t)(r & 0xFF);`,
    `            }`,
    `            mbSrvClient_${cleanId}.write(resp, (size_t)(9 + byteCount));`,
    `          } else {`,
    `            sendModbusTcpException_${cleanId}(req[0], req[1], unit, func, 0x02);`,
    `          }`,
    `        } else if (func == 0x06) {`,
    `          if (${addrLowerCheck}(uint32_t)${addrOffset} < ${regCount}U) {`,
    `            mbRegisters_${cleanId}[${addrOffset}] = valOrQty;`,
    `            formatModbusTcpJson_${cleanId}();`,
    `            mbSrvClient_${cleanId}.write(req, 12);`,
    `            updated = true;`,
    `          } else {`,
    `            sendModbusTcpException_${cleanId}(req[0], req[1], unit, func, 0x02);`,
    `          }`,
    `        } else if (func == 0x10) {`,
    `          if (len >= 13) {`,
    `            uint8_t byteCount = req[12];`,
    `            if (valOrQty >= 1 && valOrQty <= ${regCount} && byteCount == (uint8_t)(valOrQty * 2) && len >= (size_t)(13 + byteCount) && ${addrLowerCheck}(uint32_t)${addrOffset} + valOrQty <= ${regCount}U) {`,
    `              for (uint16_t i = 0; i < valOrQty; i++) {`,
    `                mbRegisters_${cleanId}[${addrOffset} + i] = (uint16_t)((req[13 + i * 2] << 8) | req[14 + i * 2]);`,
    `              }`,
    `              formatModbusTcpJson_${cleanId}();`,
    `              uint8_t resp[12] = { req[0], req[1], 0x00, 0x00, 0x00, 0x06, unit, 0x10, req[8], req[9], req[10], req[11] };`,
    `              mbSrvClient_${cleanId}.write(resp, 12);`,
    `              updated = true;`,
    `            } else {`,
    `              sendModbusTcpException_${cleanId}(req[0], req[1], unit, func, 0x02);`,
    `            }`,
    `          } else {`,
    `            sendModbusTcpException_${cleanId}(req[0], req[1], unit, func, 0x03);`,
    `          }`,
    `        } else {`,
    `          sendModbusTcpException_${cleanId}(req[0], req[1], unit, func, 0x01);`,
    `        }`,
    `      }`,
    `    }`,
    `  }`,
    `  if (mbTriggerPending_${cleanId}) {`,
    `    mbTriggerPending_${cleanId} = false;`,
    `    formatModbusTcpJson_${cleanId}();`,
    `    updated = true;`,
    `  }`,
    `  return updated;`,
    `}\n`
  );
}
