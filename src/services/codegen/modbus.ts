import type { FlowGraph, FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { resolveModbusRegisterMap, type ModbusRegisterMap } from "./modbus_register_map";

export interface ModbusSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
}

export function sanitizeModbusId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function isModbusRtuMultiWrite(node: FlowNode, regMap: ModbusRegisterMap): boolean {
  return (
    (node.data.functionCode ?? 3) === 6 &&
    (regMap.entries.length > 1 || regMap.effectiveRegCount > 1)
  );
}

export function generateModbusSection(
  nodes: FlowNode[],
  triggeredModbusIds: Set<string> = new Set(),
  profileInput?: TargetProfile,
  graph?: FlowGraph
): ModbusSection {
  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [] };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  const serialPort = profile.modbusSerial === "Serial1" ? "Serial1" : "Serial2";
  const headers = profile.isEsp8266
    ? ["#include <SoftwareSerial.h>", "#include <ModbusMaster.h>"]
    : ["#include <ModbusMaster.h>"];
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];

  for (const node of nodes) {
    const cleanId = sanitizeModbusId(node.id);
    const slaveId = node.data.slaveId ?? 1;
    const funcCode = node.data.functionCode ?? 3;
    const regMap = resolveModbusRegisterMap(node, graph);
    const regAddr = regMap.startAddress;
    const regCount = regMap.effectiveRegCount;
    const isMultiWrite = isModbusRtuMultiWrite(node, regMap);
    const baudRate = node.data.baudRate ?? 9600;
    const dePin = node.data.dePin ?? profile.defaultPins.modbusDe;
    const rxPin = node.data.rxPin ?? profile.defaultPins.modbusRx;
    const txPin = node.data.txPin ?? profile.defaultPins.modbusTx;

    globals.push(`// --- RS485 Modbus Master: ${cleanId} ---`);
    if (isMultiWrite && regMap.entries.length > 0) {
      globals.push(`// Register Map (Addr ${regAddr}..${regAddr + regCount - 1}):`);
      for (const entry of regMap.entries) {
        const safeLabel = entry.sourceLabel.replace(/[\r\n]+/g, " ");
        const safeSrc = entry.sourceNodeId.replace(/[\r\n]+/g, " ");
        globals.push(
          `//   modbusWriteRegs_${cleanId}[${entry.regIndex}] (Addr ${entry.registerAddress}) <- ${safeLabel} (${safeSrc})`
        );
      }
    }
    globals.push(
      `static const int PIN_DE_${cleanId} = ${dePin};`,
      ...(profile.isEsp8266 ? [`SoftwareSerial modbusSer_${cleanId}(${rxPin}, ${txPin});`] : []),
      `ModbusMaster modbus_${cleanId};`,
      `float modbusVal_${cleanId} = 0.0f;`,
      ...(isMultiWrite
        ? [
            `uint16_t modbusWriteRegs_${cleanId}[${regCount}] = {0};`,
            `bool modbusRegDirty_${cleanId}[${regCount}] = {false};`,
          ]
        : []),
      `char modbusStatus_${cleanId}[32] = "IDLE";`,
      `volatile bool modbusWritePending_${cleanId} = false;`,
      `volatile bool modbusTriggerPending_${cleanId} = false;`
    );
    if (!triggeredModbusIds.has(node.id)) {
      globals.push(`unsigned long lastModbusPoll_${cleanId} = 0;`);
    }

    functions.push(
      `void preTransmission_${cleanId}() { digitalWrite(PIN_DE_${cleanId}, HIGH); delayMicroseconds(50); }`,
      `void postTransmission_${cleanId}() { delayMicroseconds(50); digitalWrite(PIN_DE_${cleanId}, LOW); }`,
      ``
    );

    if (isMultiWrite) {
      functions.push(
        `void setModbusWriteVal_${cleanId}(float val, uint16_t regOffset = 0) {`,
        `  if (regOffset >= ${regCount}U) return;`,
        `  if (val < 0.0f) val = 0.0f;`,
        `  if (val > 65535.0f) val = 65535.0f;`,
        `  modbusWriteRegs_${cleanId}[regOffset] = (uint16_t)val;`,
        `  modbusRegDirty_${cleanId}[regOffset] = true;`,
        `  modbusVal_${cleanId} = val;`,
        `  modbusWritePending_${cleanId} = true;`,
        `}`,
        ``,
        `void triggerModbus_${cleanId}() {`,
        `  modbusTriggerPending_${cleanId} = true;`,
        `}`,
        ``,
        `bool pollModbus_${cleanId}() {`,
        `  bool anyDirty = false;`,
        `  for (uint16_t i = 0; i < ${regCount}U; i++) {`,
        `    if (modbusRegDirty_${cleanId}[i]) { anyDirty = true; break; }`,
        `  }`,
        `  uint8_t lastErr = modbus_${cleanId}.ku8MBSuccess;`,
        `  for (uint16_t i = 0; i < ${regCount}U; i++) {`,
        `    if (anyDirty && !modbusRegDirty_${cleanId}[i]) continue;`,
        `    uint8_t res = modbus_${cleanId}.writeSingleRegister((uint16_t)(${regAddr}U + i), modbusWriteRegs_${cleanId}[i]);`,
        `    if (res == modbus_${cleanId}.ku8MBSuccess) {`,
        `      modbusRegDirty_${cleanId}[i] = false;`,
        `    } else {`,
        `      lastErr = res;`,
        `    }`,
        `  }`,
        `  if (lastErr == modbus_${cleanId}.ku8MBSuccess) {`,
        `    snprintf(modbusStatus_${cleanId}, sizeof(modbusStatus_${cleanId}), "WRITE_OK");`,
        `    return true;`,
        `  } else {`,
        `    snprintf(modbusStatus_${cleanId}, sizeof(modbusStatus_${cleanId}), "ERR_0x%02X", lastErr);`,
        `    return false;`,
        `  }`,
        `}\n`
      );
    } else {
      const requestLine =
        funcCode === 6
          ? `  uint8_t res = modbus_${cleanId}.writeSingleRegister(${regAddr}, (uint16_t)modbusVal_${cleanId});`
          : funcCode === 4
            ? `  uint8_t res = modbus_${cleanId}.readInputRegisters(${regAddr}, ${regCount});`
            : `  uint8_t res = modbus_${cleanId}.readHoldingRegisters(${regAddr}, ${regCount});`;

      functions.push(
        `void setModbusWriteVal_${cleanId}(float val) {`,
        `  if (val < 0.0f) val = 0.0f;`,
        `  if (val > 65535.0f) val = 65535.0f;`,
        `  modbusVal_${cleanId} = val;`,
        `  modbusWritePending_${cleanId} = true;`,
        `}`,
        ``,
        `void triggerModbus_${cleanId}() {`,
        `  modbusTriggerPending_${cleanId} = true;`,
        `}`,
        ``,
        `bool pollModbus_${cleanId}() {`,
        requestLine,
        `  if (res == modbus_${cleanId}.ku8MBSuccess) {`,
        funcCode === 6
          ? `    snprintf(modbusStatus_${cleanId}, sizeof(modbusStatus_${cleanId}), "WRITE_OK");`
          : `    modbusVal_${cleanId} = (float)modbus_${cleanId}.getResponseBuffer(0);`,
        ...(funcCode === 6 ? [] : [`    snprintf(modbusStatus_${cleanId}, sizeof(modbusStatus_${cleanId}), "OK");`]),
        `    return true;`,
        `  } else {`,
        `    snprintf(modbusStatus_${cleanId}, sizeof(modbusStatus_${cleanId}), "ERR_0x%02X", res);`,
        `    return false;`,
        `  }`,
        `}\n`
      );
    }

    if (profile.isEsp8266) {
      setup.push(
        `  // Initialize ESP8266 RS485 Modbus Master ${cleanId} on SoftwareSerial @ ${baudRate} baud (RX:${rxPin}, TX:${txPin})`,
        `  pinMode(PIN_DE_${cleanId}, OUTPUT);`,
        `  digitalWrite(PIN_DE_${cleanId}, LOW);`,
        `  modbusSer_${cleanId}.begin(${baudRate});`,
        `  modbus_${cleanId}.begin(${slaveId}, modbusSer_${cleanId});`,
        `  modbus_${cleanId}.preTransmission(preTransmission_${cleanId});`,
        `  modbus_${cleanId}.postTransmission(postTransmission_${cleanId});`
      );
    } else if (profile.runtimeEngine === "generic_arduino") {
      const serialPortNum = serialPort === "Serial1" ? 1 : 2;
      setup.push(
        `  // Initialize RS485 Modbus Master ${cleanId} on ${serialPort} @ ${baudRate} baud`,
        `  pinMode(PIN_DE_${cleanId}, OUTPUT);`,
        `  digitalWrite(PIN_DE_${cleanId}, LOW);`,
        `#if defined(HAVE_HWSERIAL${serialPortNum}) || defined(ARDUINO_ARCH_RP2040)`,
        `  ${serialPort}.begin(${baudRate});`,
        `  modbus_${cleanId}.begin(${slaveId}, ${serialPort});`,
        `#else`,
        `  Serial.begin(${baudRate});`,
        `  modbus_${cleanId}.begin(${slaveId}, Serial);`,
        `#endif`,
        `  modbus_${cleanId}.preTransmission(preTransmission_${cleanId});`,
        `  modbus_${cleanId}.postTransmission(postTransmission_${cleanId});`
      );
    } else {
      setup.push(
        `  // Initialize RS485 Modbus Master ${cleanId} on ${serialPort} @ ${baudRate} baud (RX:${rxPin}, TX:${txPin})`,
        `  pinMode(PIN_DE_${cleanId}, OUTPUT);`,
        `  digitalWrite(PIN_DE_${cleanId}, LOW);`,
        `  ${serialPort}.begin(${baudRate}, SERIAL_8N1, ${rxPin}, ${txPin});`,
        `  modbus_${cleanId}.begin(${slaveId}, ${serialPort});`,
        `  modbus_${cleanId}.preTransmission(preTransmission_${cleanId});`,
        `  modbus_${cleanId}.postTransmission(postTransmission_${cleanId});`
      );
    }
  }

  return { headers, globals, setup, functions };
}
