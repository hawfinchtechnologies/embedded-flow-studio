import type { Node, Edge } from "@xyflow/react";
import type { FlowNodeData } from "../types/graph";
import { applyTargetNodeDefaults } from "./targetDefaults";

export const INITIAL_NODES: Node<FlowNodeData>[] = [
  {
    id: "node_wifi_1",
    type: "wifi",
    position: { x: 80, y: 40 },
    data: { label: "Wi-Fi Station", ssid: "Factory_IoT_WLAN" },
  },
  {
    id: "node_di_1",
    type: "gpio_in",
    position: { x: 80, y: 290 },
    data: { label: "Emergency Stop / Limit Switch", pin: 4, pull: "up" },
  },
  {
    id: "node_deb_1",
    type: "debounce",
    position: { x: 430, y: 290 },
    data: { label: "Contact Debounce", debounceMs: 50 },
  },
  {
    id: "node_do_1",
    type: "gpio_out",
    position: { x: 780, y: 120 },
    data: { label: "Status LED / Relay", pin: 2 },
  },
  {
    id: "node_mqtt_1",
    type: "mqtt_pub",
    position: { x: 780, y: 310 },
    data: { label: "MQTT Alarm Publisher", topic: "factory/machine1/alarm", qos: 1 },
  },
];

export const INITIAL_EDGES: Edge[] = [
  { id: "e1", source: "node_di_1", target: "node_deb_1", animated: true },
  { id: "e2", source: "node_deb_1", target: "node_do_1", animated: true },
  { id: "e3", source: "node_deb_1", target: "node_mqtt_1", animated: true },
];

export const DEFAULT_CUSTOM_CODE_SNIPPET = `// Inputs: payload (const char*), in_val (float)
// Return float value (e.g. PWM duty cycle 0-255)
float v = atof(payload);
return constrain(v * 2.55f, 0.0f, 255.0f);`;

export function createDefaultNodeData(type: string, targetId?: string): FlowNodeData {
  return applyTargetNodeDefaults(type, createBaseNodeData(type), targetId);
}

function createBaseNodeData(type: string): FlowNodeData {
  switch (type) {
    case "mqtt_sub":
      return {
        label: "MQTT Subscriber",
        broker: "broker.emqx.io",
        port: 1883,
        topic: "factory/fan/speed",
        qos: 0,
      };
    case "custom_code":
      return {
        label: "Custom Logic",
        returnType: "float",
        codeSnippet: DEFAULT_CUSTOM_CODE_SNIPPET,
      };
    case "pwm_out":
      return {
        label: "PWM Actuator",
        pin: 18,
        frequency: 5000,
        resolution: 8,
        initialDuty: 0,
        pwmChannel: 0,
      };
    case "proc_stats":
      return {
        label: "Processor Telemetry",
        intervalMs: 2000,
        includeTemp: true,
        includeHeap: true,
        includeUptime: true,
      };
    case "wifi":
      return {
        label: "Wi-Fi Station",
        ssid: "Factory_IoT_WLAN",
      };
    case "mqtt_pub":
      return {
        label: "MQTT Publisher",
        topic: "esp32/stats",
        broker: "broker.emqx.io",
        port: 1883,
        qos: 0,
      };
    case "deep_sleep":
      return {
        label: "Power Optimization",
        sleepSeconds: 60,
        sleepMode: "deep",
      };
    case "esp_now":
      return {
        label: "ESP-NOW Wireless",
        peerMac: "FF:FF:FF:FF:FF:FF",
        espNowRole: "both",
        channel: 1,
      };
    case "web_server":
      return {
        label: "Embedded WebServer",
        webPort: 80,
        webTitle: "ESP32 Live Studio",
        enableRestApi: true,
      };
    case "gpio_in":
      return {
        label: "Digital Input",
        pin: 4,
        pull: "up",
      };
    case "gpio_out":
      return {
        label: "Digital Output",
        pin: 2,
      };
    case "debounce":
      return {
        label: "Debounce Filter",
        debounceMs: 50,
      };
    case "json_extract":
      return {
        label: "JSON Extractor",
        jsonKey: "speed",
      };
    case "math_map":
      return {
        label: "Math Scaler / Map",
        inMin: 0,
        inMax: 100,
        outMin: 0,
        outMax: 255,
        clamp: true,
      };
    case "threshold":
      return {
        label: "Threshold Comparator",
        operator: ">",
        threshold: 50,
      };
    case "adc_in":
      return {
        label: "Analog Input (ADC)",
        pin: 34,
        adcPin: 34,
        attenuation: "11db",
        voltageRef: 3.3,
        samplesAvg: 8,
        intervalMs: 500,
      };
    case "interval_timer":
      return {
        label: "Interval Timer",
        intervalMs: 1000,
        oneShot: false,
        startOnBoot: true,
      };
    case "signal_filter":
      return {
        label: "Signal Filter",
        filterType: "ema",
        alpha: 0.2,
        windowSize: 5,
      };
    case "string_format":
      return {
        label: "String Formatter",
        inputCount: 2,
        template: '{"sensor_val":{{slot_0}}}',
        precision: 2,
      };
    case "rate_limiter":
      return {
        label: "Rate Limiter / Hysteresis",
        mode: "rate",
        minIntervalMs: 500,
        upperThreshold: 2.5,
        lowerThreshold: 1.8,
      };
    case "i2c_sensor":
      return {
        label: "I²C Sensor",
        sensorType: "bmp280",
        i2cSda: 21,
        i2cScl: 22,
        i2cAddr: 0x76,
        outputKey: "temperature",
        pollIntervalMs: 1000,
      };
    case "oled_display":
      return {
        label: "OLED Display",
        displayTitle: "System Status",
        displayLines: 2,
        i2cAddr: 0x3c,
        flipDisplay: false,
        showProgressBar: true,
      };
    case "uart_node":
      return {
        label: "UART Transceiver",
        uartPort: 2,
        baudRate: 115200,
        rxPin: 16,
        txPin: 17,
        uartMode: "rxtx",
        delimiter: "\n",
      };
    case "ble_notify":
      return {
        label: "BLE GATT Server",
        deviceName: "ESP32-Flow-BLE",
        serviceUuid: "4fafc201-1fb5-459e-8fcc-c5c9c331914b",
        charUuid: "beb5483e-36e1-4688-b7f5-ea07361b26a8",
        notifyOnChange: true,
        notifyIntervalMs: 1000,
      };
    case "logic_gate":
      return {
        label: "Logic Gate",
        gateType: "AND",
        inputCount: 2,
      };
    case "latch":
      return {
        label: "SR Latch",
        initialState: false,
        autoResetMs: 0,
        invertOutput: false,
      };
    case "counter":
      return {
        label: "Pulse Counter",
        maxCount: 100,
        stepValue: 1,
        resetOnOverflow: true,
        outputOnEvery: 1,
      };
    case "modbus_rtu":
      return {
        label: "RS485 Modbus Master",
        slaveId: 1,
        functionCode: 3,
        registerAddr: 1,
        registerCount: 1,
        baudRate: 9600,
        dePin: 4,
        pollIntervalMs: 1000,
      };
    case "lora_p2p":
      return {
        label: "LoRa P2P Transceiver",
        frequencyMhz: 915.0,
        spreadingFactor: 7,
        bandwidthKhz: 125.0,
        codingRate: 5,
        txPowerDbm: 17,
        spiCsPin: 5,
        resetPin: 14,
        irqPin: 2,
      };
    case "ota_update":
      return {
        label: "OTA Firmware Update",
        otaMode: "arduino_ota",
        otaPort: 3232,
        otaPassword: "esp32-flow-admin",
      };
    case "mqtt_tls":
      return {
        label: "Enterprise TLS MQTT",
        broker: "a1b2c3d4-ats.iot.us-east-1.amazonaws.com",
        tlsPort: 8883,
        topic: "factory/edge/telemetry",
        qos: 1,
        caCert: "-----BEGIN CERTIFICATE-----\nMIIDQTCCAimgAwIBAgITBmyfz5m/jAo54vB4ikPmljZbyjANBgkqhkiG9w0BAQsF\n-----END CERTIFICATE-----",
      };
    case "rtos_task":
      return {
        label: "FreeRTOS Task",
        coreId: 1,
        taskName: "WorkerTask",
        stackSize: 4096,
        priority: 1,
        taskDelayMs: 50,
      };
    case "modbus_tcp":
      return {
        label: "Modbus TCP Client",
        modbusTcpMode: "client",
        serverIp: "192.168.1.100",
        tcpPort: 502,
        unitId: 1,
        modbusFunction: 3,
        startAddress: 0,
        regCount: 2,
        pollIntervalMs: 1000,
      };
    default:
      return {
        label: type.toUpperCase(),
      };
  }
}

export {
  getMqttTelemetryPreset,
  getEndToEndPipelinePreset,
  getJsonParserPipelinePreset,
  getSensorTelemetryPipelinePreset,
} from "./flowPresets";

export { getSmartSensorOledHubPreset } from "./flowProtocolPresets";
export { getIndustrialGatewayPreset } from "./flowIndustrialPresets";


