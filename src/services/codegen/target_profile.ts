import { GENERIC_TARGET_PROFILES } from "./generic_targets";

export type SupportedEspTargetId = "esp32" | "esp32s3" | "esp32c3" | "esp32c6" | "esp8266";
export type SupportedGenericTargetId = "rp2040" | "stm32f401";
export type SupportedTargetId = SupportedEspTargetId | SupportedGenericTargetId;
export type RuntimeEngine = "esp32_arduino" | "esp8266_arduino" | "generic_arduino";
export type SleepWakeApi = "ext0" | "gpio_wakeup" | "gpio16_rst" | "none";
export type ModbusSerialPort = "Serial1" | "Serial2" | "SoftwareSerial";

export interface TargetDefaultPins {
  gpioIn: number;
  gpioOut: number;
  adc: number;
  pwm: number;
  i2cSda: number;
  i2cScl: number;
  uartPort: number;
  uartRx: number;
  uartTx: number;
  modbusRx: number;
  modbusTx: number;
  modbusDe: number;
  spiClk: number;
  spiMiso: number;
  spiMosi: number;
  spiCs: number;
  loraCs: number;
  loraRst: number;
  loraIrq: number;
  deepSleepWake: number | null;
}

export interface TargetProfile {
  id: SupportedTargetId;
  displayName: string;
  runtimeEngine: RuntimeEngine;
  isEsp8266: boolean;
  coreCount: 1 | 2;
  hasRtos: boolean;
  hasBle: boolean;
  hasWifi6: boolean;
  hasIeee802154: boolean;
  hasUsbNative: boolean;
  hasInternalTempSensor: boolean;
  adcBits: 10 | 12;
  adcMaxRaw: number;
  adc1Pins: readonly number[];
  adc2Pins: readonly number[];
  forbiddenFlashPins: readonly number[];
  usbPins: readonly number[];
  strappingPins: readonly number[];
  ledcMaxChannels: number | null;
  uartPorts: readonly number[];
  modbusSerial: ModbusSerialPort;
  sleepWakeApi: SleepWakeApi;
  wakePins: readonly number[];
  defaultPins: TargetDefaultPins;
  unsupportedNodeTypes: readonly string[];
  clientIdPrefix: string;
  mdnsHost: string;
  bleName: string | null;
  boardGuide: string;
  wifiHeader: "<WiFi.h>" | "<ESP8266WiFi.h>";
}

export const TARGET_PROFILES: Readonly<Record<SupportedTargetId, TargetProfile>> = {
  esp32: {
    id: "esp32",
    displayName: "ESP32-WROOM-32",
    runtimeEngine: "esp32_arduino",
    isEsp8266: false,
    coreCount: 2,
    hasRtos: true,
    hasBle: true,
    hasWifi6: false,
    hasIeee802154: false,
    hasUsbNative: false,
    hasInternalTempSensor: true,
    adcBits: 12,
    adcMaxRaw: 4095,
    adc1Pins: [32, 33, 34, 35, 36, 39],
    adc2Pins: [0, 2, 4, 12, 13, 14, 15, 25, 26, 27],
    forbiddenFlashPins: [6, 7, 8, 9, 10, 11],
    usbPins: [],
    strappingPins: [0, 2, 5, 12, 15],
    ledcMaxChannels: 16,
    uartPorts: [1, 2],
    modbusSerial: "Serial2",
    sleepWakeApi: "ext0",
    wakePins: [0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39],
    defaultPins: {
      gpioIn: 4, gpioOut: 2, adc: 34, pwm: 18,
      i2cSda: 21, i2cScl: 22,
      uartPort: 2, uartRx: 16, uartTx: 17,
      modbusRx: 16, modbusTx: 17, modbusDe: 4,
      spiClk: 18, spiMiso: 19, spiMosi: 23, spiCs: 5,
      loraCs: 5, loraRst: 14, loraIrq: 2,
      deepSleepWake: 33,
    },
    unsupportedNodeTypes: [],
    clientIdPrefix: "ESP32-",
    mdnsHost: "esp32-flow",
    bleName: "ESP32-Flow-BLE",
    boardGuide:
      "Select ESP32 Dev Module (esp32:esp32:esp32). Avoid SPI flash pins GPIO6-11 and use ADC1 (GPIO32-36, 39) alongside Wi-Fi.",
    wifiHeader: "<WiFi.h>",
  },
  esp32s3: {
    id: "esp32s3",
    displayName: "ESP32-S3-DevKitC-1",
    runtimeEngine: "esp32_arduino",
    isEsp8266: false,
    coreCount: 2,
    hasRtos: true,
    hasBle: true,
    hasWifi6: false,
    hasIeee802154: false,
    hasUsbNative: true,
    hasInternalTempSensor: true,
    adcBits: 12,
    adcMaxRaw: 4095,
    adc1Pins: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    adc2Pins: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    forbiddenFlashPins: [26, 27, 28, 29, 30, 31, 32],
    usbPins: [19, 20],
    strappingPins: [0, 3, 45, 46],
    ledcMaxChannels: 8,
    uartPorts: [1, 2],
    modbusSerial: "Serial2",
    sleepWakeApi: "ext0",
    wakePins: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
    defaultPins: {
      gpioIn: 4, gpioOut: 5, adc: 1, pwm: 5,
      i2cSda: 8, i2cScl: 9,
      uartPort: 2, uartRx: 18, uartTx: 17,
      modbusRx: 18, modbusTx: 17, modbusDe: 4,
      spiClk: 12, spiMiso: 13, spiMosi: 11, spiCs: 10,
      loraCs: 10, loraRst: 14, loraIrq: 4,
      deepSleepWake: 4,
    },
    unsupportedNodeTypes: [],
    clientIdPrefix: "ESP32S3-",
    mdnsHost: "esp32s3-flow",
    bleName: "ESP32S3-Flow-BLE",
    boardGuide:
      "Select ESP32S3 Dev Module with USB CDC On Boot enabled. Avoid flash pins GPIO26-32, native USB GPIO19-20, and Octal PSRAM GPIO33-37.",
    wifiHeader: "<WiFi.h>",
  },
  esp32c3: {
    id: "esp32c3",
    displayName: "ESP32-C3 (DevKitM / SuperMini)",
    runtimeEngine: "esp32_arduino",
    isEsp8266: false,
    coreCount: 1,
    hasRtos: true,
    hasBle: true,
    hasWifi6: false,
    hasIeee802154: false,
    hasUsbNative: true,
    hasInternalTempSensor: true,
    adcBits: 12,
    adcMaxRaw: 4095,
    adc1Pins: [0, 1, 2, 3, 4],
    adc2Pins: [5],
    forbiddenFlashPins: [12, 13, 14, 15, 16, 17],
    usbPins: [18, 19],
    strappingPins: [2, 8, 9],
    ledcMaxChannels: 6,
    uartPorts: [1],
    modbusSerial: "Serial1",
    sleepWakeApi: "gpio_wakeup",
    wakePins: [0, 1, 2, 3, 4, 5],
    defaultPins: {
      gpioIn: 3, gpioOut: 10, adc: 1, pwm: 10,
      i2cSda: 8, i2cScl: 9,
      uartPort: 1, uartRx: 6, uartTx: 7,
      modbusRx: 6, modbusTx: 7, modbusDe: 10,
      spiClk: 4, spiMiso: 5, spiMosi: 6, spiCs: 7,
      loraCs: 7, loraRst: 3, loraIrq: 10,
      deepSleepWake: 3,
    },
    unsupportedNodeTypes: [],
    clientIdPrefix: "ESP32C3-",
    mdnsHost: "esp32c3-flow",
    bleName: "ESP32C3-Flow-BLE",
    boardGuide:
      "Select ESP32C3 Dev Module with USB CDC On Boot enabled. Single-core RISC-V (Core 0, Serial1, GPIO wake 0-5). Avoid flash pins GPIO12-17 and USB GPIO18-19.",
    wifiHeader: "<WiFi.h>",
  },
  esp32c6: {
    id: "esp32c6",
    displayName: "ESP32-C6-DevKitC-1",
    runtimeEngine: "esp32_arduino",
    isEsp8266: false,
    coreCount: 1,
    hasRtos: true,
    hasBle: true,
    hasWifi6: true,
    hasIeee802154: true,
    hasUsbNative: true,
    hasInternalTempSensor: true,
    adcBits: 12,
    adcMaxRaw: 4095,
    adc1Pins: [0, 1, 2, 3, 4, 5, 6],
    adc2Pins: [],
    forbiddenFlashPins: [24, 25, 26, 27, 28, 29, 30],
    usbPins: [12, 13],
    strappingPins: [8, 9, 15],
    ledcMaxChannels: 6,
    uartPorts: [1],
    modbusSerial: "Serial1",
    sleepWakeApi: "gpio_wakeup",
    wakePins: [0, 1, 2, 3, 4, 5, 6, 7],
    defaultPins: {
      gpioIn: 2, gpioOut: 10, adc: 1, pwm: 10,
      i2cSda: 6, i2cScl: 7,
      uartPort: 1, uartRx: 22, uartTx: 23,
      modbusRx: 22, modbusTx: 23, modbusDe: 10,
      spiClk: 21, spiMiso: 20, spiMosi: 19, spiCs: 18,
      loraCs: 18, loraRst: 11, loraIrq: 10,
      deepSleepWake: 2,
    },
    unsupportedNodeTypes: [],
    clientIdPrefix: "ESP32C6-",
    mdnsHost: "esp32c6-flow",
    bleName: "ESP32C6-Flow-BLE",
    boardGuide:
      "Select ESP32C6 Dev Module (board core >= 3.0.0) with USB CDC On Boot enabled. Single-core RISC-V Wi-Fi 6 (Core 0, Serial1, GPIO wake 0-7). Avoid flash GPIO24-30 and USB GPIO12-13.",
    wifiHeader: "<WiFi.h>",
  },
  esp8266: {
    id: "esp8266",
    displayName: "ESP8266 (NodeMCU / D1 Mini)",
    runtimeEngine: "esp8266_arduino",
    isEsp8266: true,
    coreCount: 1,
    hasRtos: false,
    hasBle: false,
    hasWifi6: false,
    hasIeee802154: false,
    hasUsbNative: false,
    hasInternalTempSensor: false,
    adcBits: 10,
    adcMaxRaw: 1023,
    adc1Pins: [17],
    adc2Pins: [],
    forbiddenFlashPins: [6, 7, 8, 9, 10, 11],
    usbPins: [],
    strappingPins: [0, 2, 15],
    ledcMaxChannels: null,
    uartPorts: [],
    modbusSerial: "SoftwareSerial",
    sleepWakeApi: "gpio16_rst",
    wakePins: [],
    defaultPins: {
      gpioIn: 4, gpioOut: 2, adc: 17, pwm: 14,
      i2cSda: 4, i2cScl: 5,
      uartPort: 0, uartRx: 12, uartTx: 13,
      modbusRx: 12, modbusTx: 13, modbusDe: 4,
      spiClk: 14, spiMiso: 12, spiMosi: 13, spiCs: 15,
      loraCs: 15, loraRst: 5, loraIrq: 4,
      deepSleepWake: null,
    },
    unsupportedNodeTypes: ["ble_notify", "rtos_task"],
    clientIdPrefix: "ESP8266-",
    mdnsHost: "esp8266-flow",
    bleName: null,
    boardGuide:
      "Select NodeMCU 1.0 (ESP-12E Module) from the ESP8266 board core. Avoid flash pins GPIO6-11; use A0 (Pin 17) for 10-bit ADC and bridge GPIO16 (D0) to RST for timed deep sleep.",
    wifiHeader: "<ESP8266WiFi.h>",
  },
  ...GENERIC_TARGET_PROFILES,
};

export function resolveCodegenTarget(targetId?: string): SupportedTargetId {
  if (targetId && Object.prototype.hasOwnProperty.call(TARGET_PROFILES, targetId)) {
    return targetId as SupportedTargetId;
  }
  return "esp32";
}

export function getTargetProfile(targetId?: string): TargetProfile {
  return TARGET_PROFILES[resolveCodegenTarget(targetId)];
}
