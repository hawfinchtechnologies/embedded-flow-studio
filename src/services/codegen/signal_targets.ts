import type { FlowEdge, FlowGraph, FlowNode } from "../../types/graph";
import { escapeCString } from "./utils";
import { getPwmWriteFuncName } from "./pwm_egress";
import { getMqttPubFuncName } from "./mqtt_ingress";
import { sanitizeId } from "./data_logic";
import { sanitizeOledId } from "./oled_display";
import { sanitizeBleId } from "./ble";
import { sanitizeUartId } from "./uart";
import { sanitizeLoraId } from "./lora";
import { sanitizeMqttTlsId } from "./mqtt_tls";
import { sanitizeSpiId } from "./spi_sd";
import { sanitizeTimerId } from "./timer";
import { isModbusRtuMultiWrite, sanitizeModbusId } from "./modbus";
import { sanitizeModbusTcpId } from "./modbus_tcp";
import { resolveModbusEdgeRegisterIndex, resolveModbusRegisterMap } from "./modbus_register_map";

export interface SignalValue {
  kind: "float" | "bool" | "string";
  expr: string;
  stringExpr?: string;
  /** Set when `expr` is a fixed stack/static char array (cannot be null). */
  nonNull?: boolean;
}

export function asFloatExpr(sig: SignalValue): string {
  if (sig.kind === "float") return sig.expr;
  if (sig.kind === "bool") return `((${sig.expr}) ? 1.0f : 0.0f)`;
  return `(float)atof(${sig.expr})`;
}

export function asBoolExpr(sig: SignalValue): string {
  if (sig.kind === "bool") return `(${sig.expr})`;
  if (sig.kind === "float") return `((${sig.expr}) > 0.0f)`;
  const nonEmpty = `(${sig.expr})[0] != '\\0' && strcmp(${sig.expr}, "0") != 0 && strcasecmp(${sig.expr}, "false") != 0`;
  if (sig.nonNull) return `(${nonEmpty})`;
  return `((${sig.expr}) != nullptr && ${nonEmpty})`;
}

export function emitTextArg(
  sig: SignalValue,
  bufName: string,
  indent: string,
  lines: string[],
  preferStringExpr = true
): string {
  if (sig.kind === "string") return sig.expr;
  if (preferStringExpr && sig.stringExpr) return sig.stringExpr;
  if (sig.kind === "bool") return `(${sig.expr}) ? "true" : "false"`;
  lines.push(
    `${indent}char ${bufName}[32];`,
    `${indent}snprintf(${bufName}, sizeof(${bufName}), "%.2f", (float)(${sig.expr}));`
  );
  return bufName;
}

export function emitSignalTarget(
  edge: FlowEdge,
  node: FlowNode,
  signal: SignalValue,
  inner: string,
  lines: string[],
  graph?: FlowGraph
): void {
  switch (node.type) {
    case "gpio_out": {
      const pinVar = `PIN_${node.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
      lines.push(
        `${inner}bool gpioOutVal = ${asBoolExpr(signal)};`,
        `${inner}digitalWrite(${pinVar}, gpioOutVal ? HIGH : LOW);`,
        `${inner}Serial.printf("[GPIO] '%s' (Pin %d) -> %s\\n", "${escapeCString(node.id)}", ${pinVar}, gpioOutVal ? "HIGH" : "LOW");`
      );
      break;
    }
    case "pwm_out": {
      lines.push(`${inner}${getPwmWriteFuncName(node.id)}((uint32_t)(${asFloatExpr(signal)}));`);
      break;
    }
    case "mqtt_pub": {
      const arg = emitTextArg(signal, "pubBuf", inner, lines, false);
      lines.push(`${inner}${getMqttPubFuncName(node.id)}(${arg});`);
      break;
    }
    case "mqtt_tls": {
      const cleanId = sanitizeMqttTlsId(node.id);
      if (edge.targetHandle === "trigger") {
        lines.push(
          `${inner}if (${asBoolExpr(signal)}) {`,
          `${inner}  triggerMqttTlsPublish_${cleanId}();`,
          `${inner}}`
        );
      } else {
        const arg = emitTextArg(signal, "tlsBuf", inner, lines, false);
        const hasTrigger = Boolean(
          graph?.edges.some((e) => e.target === node.id && e.targetHandle === "trigger")
        );
        lines.push(
          hasTrigger
            ? `${inner}cacheMqttTlsPayload_${cleanId}(${arg});`
            : `${inner}publishMqttTls_${cleanId}(${arg});`
        );
      }
      break;
    }
    case "interval_timer": {
      lines.push(`${inner}setTimerEnabled_${sanitizeTimerId(node.id)}(${asBoolExpr(signal)});`);
      break;
    }
    case "modbus_rtu": {
      const cleanId = sanitizeModbusId(node.id);
      if (edge.targetHandle === "trigger") {
        lines.push(
          `${inner}if (${asBoolExpr(signal)}) {`,
          `${inner}  triggerModbus_${cleanId}();`,
          `${inner}}`
        );
      } else {
        const regMap = resolveModbusRegisterMap(node, graph);
        if (isModbusRtuMultiWrite(node, regMap)) {
          const regIdx = resolveModbusEdgeRegisterIndex(edge, node, graph);
          lines.push(`${inner}setModbusWriteVal_${cleanId}(${asFloatExpr(signal)}, ${regIdx});`);
        } else {
          lines.push(`${inner}setModbusWriteVal_${cleanId}(${asFloatExpr(signal)});`);
        }
      }
      break;
    }
    case "oled_display": {
      const cleanId = sanitizeOledId(node.id);
      if (edge.targetHandle === "progress") {
        lines.push(`${inner}setOledProgress_${cleanId}(constrain((${asFloatExpr(signal)}) / 100.0f, 0.0f, 1.0f));`);
      } else if (edge.targetHandle === "line_2") {
        if (signal.kind === "string" || (edge.sourceHandle === "json" && signal.stringExpr)) {
          lines.push(`${inner}setOledLine2_${cleanId}(${signal.kind === "string" ? signal.expr : signal.stringExpr});`);
        } else if (signal.kind === "bool") {
          lines.push(
            `${inner}char oledBuf[32];`,
            `${inner}snprintf(oledBuf, sizeof(oledBuf), "State: %s", (${signal.expr}) ? "HIGH" : "LOW");`,
            `${inner}setOledLine2_${cleanId}(oledBuf);`
          );
        } else {
          lines.push(
            `${inner}char oledBuf[32];`,
            `${inner}snprintf(oledBuf, sizeof(oledBuf), "Val: %.2f", (float)(${signal.expr}));`,
            `${inner}setOledLine2_${cleanId}(oledBuf);`
          );
        }
      } else if (edge.sourceHandle === "json" && signal.stringExpr && !edge.targetHandle) {
        lines.push(`${inner}setOledLine2_${cleanId}(${signal.stringExpr});`);
      } else if (signal.kind === "string") {
        lines.push(`${inner}setOledLine1_${cleanId}(${signal.expr});`);
      } else if (signal.kind === "bool") {
        lines.push(
          `${inner}char oledBuf[32];`,
          `${inner}snprintf(oledBuf, sizeof(oledBuf), "State: %s", (${signal.expr}) ? "HIGH" : "LOW");`,
          `${inner}setOledLine1_${cleanId}(oledBuf);`
        );
      } else {
        lines.push(
          `${inner}char oledBuf[32];`,
          `${inner}snprintf(oledBuf, sizeof(oledBuf), "Val: %.2f", (float)(${signal.expr}));`,
          `${inner}setOledLine1_${cleanId}(oledBuf);`
        );
      }
      break;
    }
    case "ble_notify": {
      const arg = emitTextArg(signal, "bleBuf", inner, lines, true);
      lines.push(`${inner}notifyBle_${sanitizeBleId(node.id)}(${arg});`);
      break;
    }
    case "uart_node": {
      const arg = emitTextArg(signal, "uartBuf", inner, lines, true);
      lines.push(`${inner}sendUart_${sanitizeUartId(node.id)}(${arg});`);
      break;
    }
    case "lora_p2p": {
      const cleanId = sanitizeLoraId(node.id);
      if (edge.targetHandle === "trigger") {
        lines.push(
          `${inner}if (${asBoolExpr(signal)}) {`,
          `${inner}  triggerLoRaTx_${cleanId}();`,
          `${inner}}`
        );
      } else {
        const arg = emitTextArg(signal, "loraBuf", inner, lines, true);
        const hasTrigger = Boolean(
          graph?.edges.some((e) => e.target === node.id && e.targetHandle === "trigger")
        );
        lines.push(
          hasTrigger
            ? `${inner}cacheLoRaTx_${cleanId}(${arg});`
            : `${inner}sendLoRaPacket_${cleanId}(${arg});`
        );
      }
      break;
    }
    case "spi_device": {
      const cleanId = sanitizeSpiId(node.id);
      if (edge.targetHandle === "trigger") {
        lines.push(
          `${inner}if (${asBoolExpr(signal)}) {`,
          `${inner}  triggerSdFlush_${cleanId}();`,
          `${inner}}`
        );
      } else {
        const arg = emitTextArg(signal, "sdBuf", inner, lines, true);
        const hasTrigger = Boolean(
          graph?.edges.some((e) => e.target === node.id && e.targetHandle === "trigger")
        );
        lines.push(
          hasTrigger
            ? `${inner}cacheSdData_${cleanId}(${arg});`
            : `${inner}appendSdLog_${cleanId}(${arg});`
        );
      }
      break;
    }
    case "web_server": {
      const arg = emitTextArg(signal, "webBuf", inner, lines, true);
      lines.push(`${inner}updateWebTelemetry(${arg});`);
      break;
    }
    case "rtos_task": {
      const cleanId = sanitizeId(node.id);
      const taskName = escapeCString(String(node.data.taskName ?? `Task_${cleanId}`).slice(0, 16));
      lines.push(
        `${inner}${cleanId}_taskEnabled = ${asBoolExpr(signal)};`,
        `${inner}Serial.printf("[RTOS] Task '%s' %s\\n", "${taskName}", ${cleanId}_taskEnabled ? "ENABLED" : "PAUSED");`
      );
      break;
    }
    case "deep_sleep": {
      const cleanId = sanitizeId(node.id);
      lines.push(
        `${inner}if (${asBoolExpr(signal)}) {`,
        `${inner}  requestSleep_${cleanId}();`,
        `${inner}}`
      );
      break;
    }
    case "esp_now": {
      const cleanId = sanitizeId(node.id);
      const arg = emitTextArg(signal, "espNowBuf", inner, lines, true);
      lines.push(`${inner}sendEspNow_${cleanId}(${arg});`);
      break;
    }
    case "ota_update": {
      const cleanId = sanitizeId(node.id);
      lines.push(
        `${inner}if (${asBoolExpr(signal)}) {`,
        `${inner}  triggerOtaCheck_${cleanId}();`,
        `${inner}}`
      );
      break;
    }
    case "modbus_tcp": {
      const cleanId = sanitizeModbusTcpId(node.id);
      if (edge.targetHandle === "trigger") {
        lines.push(
          `${inner}if (${asBoolExpr(signal)}) {`,
          `${inner}  triggerModbusTcp_${cleanId}();`,
          `${inner}}`
        );
      } else {
        const regIdx = resolveModbusEdgeRegisterIndex(edge, node, graph);
        lines.push(`${inner}setModbusTcpWriteVal_${cleanId}(${asFloatExpr(signal)}, ${regIdx});`);
      }
      break;
    }
    default:
      break;
  }
}
