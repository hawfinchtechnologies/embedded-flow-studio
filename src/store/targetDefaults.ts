import type { FlowNode, FlowNodeData } from "../types/graph";
import { getTargetProfile, TARGET_PROFILES } from "../services/codegen/target_profile";

const MAX_SUBFLOW_DEPTH = 8;

function isKnownEspTarget(targetId?: string): boolean {
  return Boolean(targetId && Object.prototype.hasOwnProperty.call(TARGET_PROFILES, targetId));
}

/**
 * Returns target-safe default node configuration overrides for the active microcontroller.
 * Ensures newly placed blocks never inherit out-of-range, SPI-flash, or USB-conflicting pins.
 */
export function getTargetNodeOverrides(
  type: string,
  targetId?: string
): Partial<FlowNodeData> {
  if (!targetId) {
    return {};
  }

  if (targetId === "rp2040") {
    switch (type) {
      case "adc_in":
        return { pin: 26, adcPin: 26 };
      case "gpio_out":
        return { pin: 25 };
      case "gpio_in":
        return { pin: 14 };
      case "pwm_out":
        return { pin: 16 };
      case "i2c_sensor":
      case "oled_display":
        return { i2cSda: 4, i2cScl: 5 };
      case "uart_node":
        return { uartPort: 1, rxPin: 5, txPin: 4 };
      case "spi_device":
        return { spiCsPin: 17, spiClkPin: 18, spiMisoPin: 16, spiMosiPin: 19 };
      default:
        return {};
    }
  }

  if (!isKnownEspTarget(targetId)) {
    return {};
  }

  const profile = getTargetProfile(targetId);
  const pins = profile.defaultPins;

  switch (type) {
    case "gpio_in":
      return { pin: pins.gpioIn };
    case "gpio_out":
      return { pin: pins.gpioOut };
    case "adc_in":
      return { pin: pins.adc, adcPin: pins.adc };
    case "pwm_out":
      return profile.isEsp8266
        ? { pin: pins.pwm, frequency: 1000, resolution: 10 }
        : { pin: pins.pwm, pwmChannel: 0 };
    case "i2c_sensor":
      return { i2cSda: pins.i2cSda, i2cScl: pins.i2cScl };
    case "oled_display":
      return { i2cSda: pins.i2cSda, i2cScl: pins.i2cScl };
    case "uart_node":
      return {
        uartPort: pins.uartPort,
        rxPin: pins.uartRx,
        txPin: pins.uartTx,
        ...(profile.isEsp8266 ? { baudRate: 9600 } : {}),
      };
    case "modbus_rtu":
      return {
        uartPort: profile.modbusSerial === "Serial1" ? 1 : profile.modbusSerial === "Serial2" ? 2 : 0,
        rxPin: pins.modbusRx,
        txPin: pins.modbusTx,
        dePin: pins.modbusDe,
      };
    case "spi_device":
      return {
        spiCsPin: pins.spiCs,
        spiClkPin: pins.spiClk,
        spiMisoPin: pins.spiMiso,
        spiMosiPin: pins.spiMosi,
      };
    case "lora_p2p":
      return {
        spiCsPin: pins.loraCs,
        resetPin: pins.loraRst,
        irqPin: pins.loraIrq,
      };
    case "rtos_task":
      return { coreId: profile.coreCount === 1 ? 0 : 1 };
    case "ble_notify":
      return profile.bleName ? { deviceName: profile.bleName } : {};
    case "web_server":
      return {
        webTitle:
          profile.id === "esp32"
            ? "ESP32 Live Studio"
            : profile.isEsp8266
              ? "ESP8266 Live Studio"
              : `${profile.displayName} Live Studio`,
      };
    case "mqtt_pub":
      return { topic: `${profile.id}/stats` };
    case "mqtt_sub":
      return { topic: `${profile.id}/commands` };
    case "proc_stats":
      return { includeTemp: profile.hasInternalTempSensor };
    case "ota_update":
      return { otaPort: profile.isEsp8266 ? 8266 : 3232 };
    default:
      return {};
  }
}

export function applyTargetNodeDefaults(
  type: string,
  base: FlowNodeData,
  targetId?: string
): FlowNodeData {
  const overrides = getTargetNodeOverrides(type, targetId);
  return { ...base, ...overrides };
}

/**
 * Recursively normalizes hardware-fixed single-choice node fields (single-core affinity,
 * single-UART port assignments) when retargeting an existing flow to a different MCU.
 */
export function reconcileNodesForTarget<T extends { type?: string; data: FlowNodeData } = FlowNode>(
  nodes: T[],
  targetId: string,
  depth = 0
): T[] {
  if (!isKnownEspTarget(targetId) || depth > MAX_SUBFLOW_DEPTH) {
    return nodes;
  }

  const profile = getTargetProfile(targetId);
  let changedAny = false;

  const nextNodes = nodes.map((node) => {
    const data = node.data;
    let patch: Partial<FlowNodeData> | null = null;

    if (node.type === "rtos_task") {
      if (profile.coreCount === 1 && data.coreId !== 0) {
        patch = { coreId: 0 };
      }
    } else if (node.type === "uart_node") {
      if (
        profile.uartPorts.length > 0 &&
        data.uartPort !== undefined &&
        !profile.uartPorts.includes(data.uartPort)
      ) {
        patch = { uartPort: profile.uartPorts[0] };
      }
    } else if (node.type === "modbus_rtu") {
      if (profile.modbusSerial === "Serial1" && data.uartPort !== 1) {
        patch = { uartPort: 1 };
      } else if (profile.isEsp8266 && data.uartPort !== 0) {
        patch = { uartPort: 0 };
      } else if (
        profile.modbusSerial === "Serial2" &&
        data.uartPort !== undefined &&
        ![1, 2].includes(data.uartPort)
      ) {
        patch = { uartPort: 2 };
      }
    } else if (node.type === "oled_display") {
      if (
        data.i2cSda !== profile.defaultPins.i2cSda ||
        data.i2cScl !== profile.defaultPins.i2cScl
      ) {
        patch = {
          i2cSda: profile.defaultPins.i2cSda,
          i2cScl: profile.defaultPins.i2cScl,
        };
      }
    } else if (node.type === "spi_device") {
      if (
        data.spiClkPin !== profile.defaultPins.spiClk ||
        data.spiMisoPin !== profile.defaultPins.spiMiso ||
        data.spiMosiPin !== profile.defaultPins.spiMosi
      ) {
        patch = {
          spiClkPin: profile.defaultPins.spiClk,
          spiMisoPin: profile.defaultPins.spiMiso,
          spiMosiPin: profile.defaultPins.spiMosi,
        };
      }
    } else if (node.type === "adc_in" && profile.isEsp8266) {
      if ((data.adcPin ?? data.pin) !== 17 || (data.pin !== undefined && data.pin !== 17)) {
        patch = { pin: 17, adcPin: 17 };
      }
    } else if (node.type === "deep_sleep" && profile.isEsp8266) {
      if (data.wakePin !== undefined) {
        patch = { wakePin: undefined };
      }
    } else if (node.type === "proc_stats" && profile.isEsp8266) {
      if (data.includeTemp !== false) {
        patch = { includeTemp: false };
      }
    } else if (node.type === "gpio_in" && profile.isEsp8266) {
      const pinNum = data.pin ?? profile.defaultPins.gpioIn;
      if (pinNum <= 15 && data.pull === "down") {
        patch = { pull: "up" };
      } else if (pinNum === 16 && data.pull === "up") {
        patch = { pull: "down" };
      }
    }

    let nextSubflowNodes = data.subflowNodes;
    if (
      Array.isArray(data.subflowNodes) &&
      data.subflowNodes.length > 0 &&
      depth < MAX_SUBFLOW_DEPTH
    ) {
      const reconciledChildren = reconcileNodesForTarget(data.subflowNodes, targetId, depth + 1);
      if (reconciledChildren !== data.subflowNodes) {
        nextSubflowNodes = reconciledChildren;
      }
    }

    if (patch || nextSubflowNodes !== data.subflowNodes) {
      changedAny = true;
      return {
        ...node,
        data: {
          ...data,
          ...(patch ?? {}),
          ...(nextSubflowNodes !== data.subflowNodes ? { subflowNodes: nextSubflowNodes } : {}),
        },
      };
    }

    return node;
  });

  return changedAny ? nextNodes : nodes;
}
