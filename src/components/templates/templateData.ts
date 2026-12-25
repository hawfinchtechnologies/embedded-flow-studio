import type { FlowGraph } from "../../types/graph";
import { ESP_FAMILY_TEMPLATES } from "./espFamilyTemplates";
import { ESP8266_TEMPLATES } from "./esp8266Templates";

export interface TemplateDefinition {
  id: string;
  title: string;
  description: string;
  category: "Agriculture" | "Industrial" | "Long-Range Mesh" | "Healthcare";
  targetId: "esp32" | "esp32s3" | "esp32c3" | "esp32c6" | "esp8266" | "rp2040" | "stm32";
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  tags: string[];
  graph: FlowGraph;
}

const BASE_TEMPLATES: TemplateDefinition[] = [
  {
    id: "smart_irrigation",
    title: "Smart Agricultural Irrigation System",
    description: "Sample capacitive soil moisture via ADC1, filter via EMA smoothing, evaluate dry threshold, and actuate solenoid valve relay with MQTT sync.",
    category: "Agriculture",
    targetId: "esp32",
    difficulty: "Beginner",
    tags: ["ADC", "EMA Filter", "Relay", "Wi-Fi", "MQTT"],
    graph: {
      targetId: "esp32",
      nodes: [
        { id: "tmr_1", type: "interval_timer", position: { x: 80, y: 180 }, data: { label: "Sample Cadence", intervalMs: 5000, startOnBoot: true } },
        { id: "adc_1", type: "adc_in", position: { x: 340, y: 180 }, data: { label: "Soil Probe (ADC1)", adcPin: 34, attenuation: "11db", samplesAvg: 8 } },
        { id: "flt_1", type: "signal_filter", position: { x: 600, y: 180 }, data: { label: "EMA Smoother", filterType: "ema", alpha: 0.25 } },
        { id: "thr_1", type: "threshold", position: { x: 860, y: 180 }, data: { label: "Moisture Check", threshold: 1.8, operator: "<" } },
        { id: "rel_1", type: "gpio_out", position: { x: 1120, y: 180 }, data: { label: "Solenoid Relay", pin: 2 } },
        { id: "wif_1", type: "wifi", position: { x: 600, y: 40 }, data: { label: "Farm Wi-Fi", ssid: "Farm_WLAN_IoT" } },
        { id: "mqt_1", type: "mqtt_pub", position: { x: 860, y: 40 }, data: { label: "Cloud Sync", topic: "farm/irrigation/valve", qos: 1 } },
      ],
      edges: [
        { id: "e1", source: "tmr_1", target: "adc_1", animated: true },
        { id: "e2", source: "adc_1", target: "flt_1", animated: true },
        { id: "e3", source: "flt_1", target: "thr_1", animated: true },
        { id: "e4", source: "thr_1", target: "rel_1", animated: true },
        { id: "e5", source: "flt_1", target: "mqt_1", animated: true },
      ],
    },
  },
  {
    id: "industrial_energy",
    title: "Industrial Energy & Power Monitor",
    description: "Polls RS485 Modbus RTU energy meters (FC04), scales registers, renders live voltage on SSD1306 OLED, and uploads telemetry.",
    category: "Industrial",
    targetId: "esp32",
    difficulty: "Advanced",
    tags: ["Modbus RTU", "RS485", "OLED SSD1306", "Math Map"],
    graph: {
      targetId: "esp32",
      nodes: [
        { id: "tmr_2", type: "interval_timer", position: { x: 80, y: 160 }, data: { label: "Poll 1Hz", intervalMs: 1000, startOnBoot: true } },
        { id: "mod_2", type: "modbus_rtu", position: { x: 340, y: 160 }, data: { label: "Power Meter", slaveId: 1, registerAddr: 30001, registerCount: 2, functionCode: 4, dePin: 4 } },
        { id: "map_2", type: "math_map", position: { x: 600, y: 160 }, data: { label: "Raw to Volts", inMin: 0, inMax: 65535, outMin: 0, outMax: 480, clamp: true } },
        { id: "oled_2", type: "oled_display", position: { x: 860, y: 80 }, data: { label: "Panel Display", i2cAddr: 60, displayTitle: "Line Voltage (VAC)" } },
        { id: "mqt_2", type: "mqtt_pub", position: { x: 860, y: 240 }, data: { label: "SCADA Telemetry", topic: "factory/meter/voltage", qos: 1 } },
      ],
      edges: [
        { id: "e20", source: "tmr_2", target: "mod_2", animated: true },
        { id: "e21", source: "mod_2", target: "map_2", animated: true },
        { id: "e22", source: "map_2", target: "oled_2", animated: true },
        { id: "e23", source: "map_2", target: "mqt_2", animated: true },
      ],
    },
  },
  {
    id: "lora_mesh_gateway",
    title: "Sub-1GHz Environmental Mesh Gateway",
    description: "Receives remote sensor telemetry packets over SX1278 LoRa P2P, extracts JSON payload, and hosts real-time Web Server dashboard.",
    category: "Long-Range Mesh",
    targetId: "esp32",
    difficulty: "Intermediate",
    tags: ["LoRa P2P", "JSON Extract", "Web Server", "ESP32"],
    graph: {
      targetId: "esp32",
      nodes: [
        { id: "lora_3", type: "lora_p2p", position: { x: 80, y: 160 }, data: { label: "SX1278 Gateway", frequencyMhz: 868.0, spreadingFactor: 7, bandwidthKhz: 125, txPowerDbm: 14, spiCsPin: 5, resetPin: 14, irqPin: 26 } },
        { id: "ext_3", type: "json_extract", position: { x: 360, y: 160 }, data: { label: "Parse Temp", jsonKey: "temperature" } },
        { id: "web_3", type: "web_server", position: { x: 640, y: 120 }, data: { label: "HTTP Dashboard", webPort: 80, webTitle: "Remote Weather Station" } },
        { id: "led_3", type: "gpio_out", position: { x: 640, y: 260 }, data: { label: "Rx Packet Blink", pin: 2 } },
      ],
      edges: [
        { id: "e30", source: "lora_3", target: "ext_3", animated: true },
        { id: "e31", source: "ext_3", target: "web_3", animated: true },
        { id: "e32", source: "lora_3", target: "led_3", animated: true },
      ],
    },
  },
  {
    id: "ble_health_tag",
    title: "BLE Wearable Pulse & Health Tag",
    description: "Reads I2C medical/environmental telemetry at 4Hz, applies hysteresis rate limiter, and notifies connected iOS/Android central via BLE GATT.",
    category: "Healthcare",
    targetId: "esp32",
    difficulty: "Intermediate",
    tags: ["BLE GATT", "I2C Sensor", "Rate Limiter", "Healthcare"],
    graph: {
      targetId: "esp32",
      nodes: [
        { id: "tmr_4", type: "interval_timer", position: { x: 80, y: 160 }, data: { label: "4Hz Poller", intervalMs: 250, startOnBoot: true } },
        { id: "i2c_4", type: "i2c_sensor", position: { x: 340, y: 160 }, data: { label: "Medical Sensor", sensorType: "sht31", i2cAddr: 68, outputKey: "temp" } },
        { id: "rate_4", type: "rate_limiter", position: { x: 600, y: 160 }, data: { label: "Hysteresis Limit", mode: "hysteresis", minIntervalMs: 1000 } },
        { id: "ble_4", type: "ble_notify", position: { x: 860, y: 160 }, data: { label: "GATT Health Service", deviceName: "CardioTag-HR", serviceUuid: "180D", charUuid: "2A37", notifyOnChange: true } },
      ],
      edges: [
        { id: "e40", source: "tmr_4", target: "i2c_4", animated: true },
        { id: "e41", source: "i2c_4", target: "rate_4", animated: true },
        { id: "e42", source: "rate_4", target: "ble_4", animated: true },
      ],
    },
  },
  {
    id: "vibration_alarm_latch",
    title: "High-Frequency Vibration Alarm & Latch",
    description: "Continuous ADC sampling of piezoelectric vibration transducer on RP2040, SMA smoothing, threshold trip, and hardware alarm latch.",
    category: "Industrial",
    targetId: "rp2040",
    difficulty: "Intermediate",
    tags: ["RP2040", "ADC", "SMA Filter", "Latch", "Safety"],
    graph: {
      targetId: "rp2040",
      nodes: [
        { id: "tmr_5", type: "interval_timer", position: { x: 80, y: 160 }, data: { label: "20Hz Sample", intervalMs: 50, startOnBoot: true } },
        { id: "adc_5", type: "adc_in", position: { x: 340, y: 160 }, data: { label: "Piezo Transducer", adcPin: 26 } },
        { id: "flt_5", type: "signal_filter", position: { x: 600, y: 160 }, data: { label: "SMA Filter (10pt)", filterType: "sma", windowSize: 10 } },
        { id: "thr_5", type: "threshold", position: { x: 860, y: 160 }, data: { label: "G-Shock Limit", threshold: 2.2, operator: ">" } },
        { id: "lat_5", type: "latch", position: { x: 1120, y: 160 }, data: { label: "Alarm Memory Lock", initialState: false } },
        { id: "buz_5", type: "gpio_out", position: { x: 1380, y: 160 }, data: { label: "E-Stop Klaxon", pin: 15 } },
      ],
      edges: [
        { id: "e50", source: "tmr_5", target: "adc_5", animated: true },
        { id: "e51", source: "adc_5", target: "flt_5", animated: true },
        { id: "e52", source: "flt_5", target: "thr_5", animated: true },
        { id: "e53", source: "thr_5", target: "lat_5", animated: true },
        { id: "e54", source: "lat_5", target: "buz_5", animated: true },
      ],
    },
  },
];

export const CURATED_TEMPLATES: TemplateDefinition[] = [
  ...BASE_TEMPLATES,
  ...ESP_FAMILY_TEMPLATES,
  ...ESP8266_TEMPLATES,
];
