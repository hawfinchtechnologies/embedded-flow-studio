import { describe, it, expect } from "vitest";
import {
  generateFirmware,
  generateEsp32Firmware,
  TARGET_PROFILES,
  type SupportedEspTargetId,
} from "../services/codegen";
import { ESP_FAMILY_TEMPLATES } from "../components/templates/espFamilyTemplates";
import type { FlowGraph } from "../types/graph";

const ESP32_FAMILY: readonly SupportedEspTargetId[] = ["esp32", "esp32s3", "esp32c3", "esp32c6"];

const SYNTHETIC_CA_PEM = [
  "-----BEGIN CERTIFICATE-----",
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtestSyntheticRootCA",
  "-----END CERTIFICATE-----",
].join("\n");

function buildFullFeatureGraph(targetId: SupportedEspTargetId): FlowGraph {
  const p = TARGET_PROFILES[targetId];
  return {
    targetId,
    nodes: [
      { id: "w1", type: "wifi", data: { ssid: "Plant_Net", password: "PlantPass123" } },
      { id: "in1", type: "gpio_in", data: { pull: "up" } },
      { id: "deb1", type: "debounce", data: { debounceMs: 40 } },
      { id: "out1", type: "gpio_out", data: {} },
      { id: "adc1", type: "adc_in", data: { attenuation: "11db", voltageRef: 3.3, samplesAvg: 8 } },
      { id: "tmr1", type: "interval_timer", data: { intervalMs: 1000, startOnBoot: true } },
      { id: "flt1", type: "signal_filter", data: { filterType: "ema", alpha: 0.25 } },
      { id: "map1", type: "math_map", data: { inMin: 0, inMax: 3.3, outMin: 0, outMax: 255, clamp: true } },
      { id: "thr1", type: "threshold", data: { operator: ">", threshold: 120 } },
      { id: "fmt1", type: "string_format", data: { inputCount: 1, template: '{"v":{{slot_0}}}', precision: 2 } },
      { id: "rl1", type: "rate_limiter", data: { mode: "rate", minIntervalMs: 500 } },
      { id: "pwm1", type: "pwm_out", data: { frequency: 5000, resolution: 8 } },
      { id: "i2c1", type: "i2c_sensor", data: { sensorType: "bmp280", i2cAddr: 0x76, pollIntervalMs: 1000 } },
      { id: "oled1", type: "oled_display", data: { displayTitle: "Hub", i2cAddr: 0x3c } },
      { id: "uart1", type: "uart_node", data: { baudRate: 115200, uartMode: "rxtx", delimiter: "\n" } },
      { id: "ble1", type: "ble_notify", data: { serviceUuid: "181A", charUuid: "2A6E" } },
      { id: "gate1", type: "logic_gate", data: { gateType: "AND", inputCount: 2 } },
      { id: "lat1", type: "latch", data: { initialState: false } },
      { id: "cnt1", type: "counter", data: { maxCount: 100, stepValue: 1 } },
      { id: "mb1", type: "modbus_rtu", data: { slaveId: 1, functionCode: 3, registerAddr: 10, registerCount: 1, baudRate: 9600 } },
      { id: "lora1", type: "lora_p2p", data: { frequencyMhz: 915, spreadingFactor: 7, bandwidthKhz: 125, codingRate: 5, txPowerDbm: 14 } },
      { id: "ota1", type: "ota_update", data: { otaMode: "arduino_ota", otaPort: 3232, otaPassword: "OtaSecretValue" } },
      { id: "tls1", type: "mqtt_tls", data: { broker: "iot.example.com", tlsPort: 8883, topic: "plant/tls", caCert: SYNTHETIC_CA_PEM } },
      { id: "sd1", type: "spi_device", data: { sdFileName: "/log.txt", maxFileSizeKb: 256 } },
      { id: "rtos1", type: "rtos_task", data: { coreId: 1, taskName: "Worker0", stackSize: 4096, priority: 2, taskDelayMs: 50 } },
      { id: "mbtcp1", type: "modbus_tcp", data: { modbusTcpMode: "client", serverIp: "192.168.1.50", tcpPort: 502, unitId: 1, modbusFunction: 3, regCount: 2 } },
      { id: "web1", type: "web_server", data: { webPort: 80, enableRestApi: true } },
      { id: "en1", type: "esp_now", data: { peerMac: "FF:FF:FF:FF:FF:FF", channel: 1, espNowRole: "both" } },
      { id: "pub1", type: "mqtt_pub", data: { broker: "broker.emqx.io", port: 1883, qos: 1 } },
      { id: "sub1", type: "mqtt_sub", data: { broker: "broker.emqx.io", port: 1883, qos: 0 } },
      { id: "je1", type: "json_extract", data: { jsonKey: "cmd" } },
      { id: "cc1", type: "custom_code", data: { returnType: "float", codeSnippet: "return in_val * 2.0f;" } },
      { id: "ps1", type: "proc_stats", data: { intervalMs: 2000, includeTemp: true, includeHeap: true, includeUptime: true } },
      { id: "slp1", type: "deep_sleep", data: { sleepMode: "deep", sleepSeconds: 60, wakePin: p.defaultPins.deepSleepWake ?? 3, wakeLevel: "LOW" } },
      {
        id: "sf1",
        type: "subflow",
        data: {
          subflowName: "Nested",
          subflowNodes: [{ id: "sf_cc", type: "custom_code", data: { returnType: "float", codeSnippet: "return in_val;" } }],
          subflowEdges: [],
        },
      },
    ],
    edges: [
      { id: "e1", source: "in1", target: "deb1" },
      { id: "e2", source: "deb1", target: "out1" },
      { id: "e3", source: "tmr1", target: "adc1" },
      { id: "e4", source: "adc1", sourceHandle: "voltage", target: "flt1" },
      { id: "e5", source: "flt1", target: "map1" },
      { id: "e6", source: "map1", target: "pwm1" },
      { id: "e7", source: "map1", target: "thr1" },
      { id: "e8", source: "flt1", target: "rl1" },
      { id: "e9", source: "rl1", target: "fmt1", targetHandle: "slot_0" },
      { id: "e10", source: "fmt1", target: "pub1" },
      { id: "e11", source: "sub1", target: "je1" },
      { id: "e12", source: "je1", target: "cc1" },
      { id: "e13", source: "rtos1", sourceHandle: "tick", target: "mb1", targetHandle: "trigger" },
      { id: "e14", source: "thr1", target: "gate1", targetHandle: "in_0" },
      { id: "e15", source: "deb1", target: "gate1", targetHandle: "in_1" },
      { id: "e16", source: "gate1", target: "lat1" },
      { id: "e17", source: "lat1", target: "cnt1" },
    ],
  };
}

describe("Shared ESP32-Family Codegen (esp32, esp32s3, esp32c3, esp32c6)", () => {
  it("keeps generateEsp32Firmware as an exact alias for generateFirmware", () => {
    const graph = buildFullFeatureGraph("esp32s3");
    expect(generateEsp32Firmware(graph, { obfuscateSecrets: true })).toEqual(
      generateFirmware(graph, { obfuscateSecrets: true })
    );
  });

  it.each(ESP32_FAMILY)("emits hardware-accurate firmware for all 35 nodes on %s", (targetId) => {
    const profile = TARGET_PROFILES[targetId];
    const graph = buildFullFeatureGraph(targetId);
    const res = generateFirmware(graph, { obfuscateSecrets: true });
    const code = res.files.map((f) => f.content).join("\n");

    // Target banner, mDNS, BLE, MQTT prefixes, and board-safe default pins
    expect(code).toContain(`Target: ${profile.displayName} (${profile.id})`);
    expect(code).toContain(`MDNS.begin("${profile.mdnsHost}")`);
    expect(code).toContain(`BLEDevice::init("${profile.bleName}")`);
    expect(code).toContain(`"${profile.clientIdPrefix}" + String(random(0xffff), HEX)`);
    expect(code).toContain(`Wire.begin(${profile.defaultPins.i2cSda}, ${profile.defaultPins.i2cScl});`);
    expect(code).toContain(`const int PIN_ADC_adc1 = ${profile.defaultPins.adc};`);
    expect(code).toContain(`const int PIN_PWM_PWM1 = ${profile.defaultPins.pwm};`);
    expect(code).toContain(`static const int PIN_LORA_CS_lora1 = ${profile.defaultPins.loraCs};`);
    expect(code).toContain(`static const int PIN_LORA_RST_lora1 = ${profile.defaultPins.loraRst};`);
    expect(code).toContain(`static const int PIN_LORA_IRQ_lora1 = ${profile.defaultPins.loraIrq};`);
    expect(code).toContain(`const int SPI_CS_sd1 = ${profile.defaultPins.spiCs};`);

    // Secret obfuscation active & mbedTLS pinned Root CA (zero setInsecure)
    expect(code).toContain("OBF_WIFI_SSID");
    expect(code).toContain("OBF_OTA_PASS_ota1");
    expect(code).not.toContain("PlantPass123");
    expect(code).not.toContain("OtaSecretValue");
    expect(code).toContain("tlsClient_tls1.setCACert(CA_CERT_tls1);");
    expect(code).not.toContain("setInsecure()");

    if (targetId === "esp32c3" || targetId === "esp32c6") {
      // Single-core RISC-V invariants: ZERO ext0, ZERO Serial2, ZERO HardwareSerial(2), Core 0 ONLY
      expect(code).toContain("esp_deep_sleep_enable_gpio_wakeup(");
      expect(code).toContain("ESP_SLEEP_WAKEUP_GPIO");
      expect(code).not.toContain("esp_sleep_enable_ext0_wakeup");
      expect(code).not.toContain("ESP_SLEEP_WAKEUP_EXT0");

      expect(code).toContain("HardwareSerial SerialPort_uart1(1);");
      expect(code).toContain(`Serial1.begin(9600, SERIAL_8N1, ${profile.defaultPins.modbusRx}, ${profile.defaultPins.modbusTx});`);
      expect(code).toContain("modbus_mb1.begin(1, Serial1);");
      expect(code).not.toContain("Serial2");
      expect(code).not.toContain("HardwareSerial(2)");

      // Core 1 requested in graph must be clamped to Core 0
      expect(code).toContain("// --- FreeRTOS Pinned Task: rtos1 (Core 0, Prio 2) ---");
      expect(code).toMatch(/&rtos1_taskHandle,\n\s+0\n\s+\);/);
    } else {
      // Dual-core Xtensa (esp32 / esp32s3)
      expect(code).toContain("esp_sleep_enable_ext0_wakeup(");
      expect(code).toContain("ESP_SLEEP_WAKEUP_EXT0");
      expect(code).toContain("HardwareSerial SerialPort_uart1(2);");
      expect(code).toContain(`Serial2.begin(9600, SERIAL_8N1, ${profile.defaultPins.modbusRx}, ${profile.defaultPins.modbusTx});`);
      expect(code).toContain("// --- FreeRTOS Pinned Task: rtos1 (Core 1, Prio 2) ---");
    }
  });

  it("forces Serial1 on esp32c3/esp32c6 even when uartPort: 2 was explicitly left on a UART node", () => {
    for (const targetId of ["esp32c3", "esp32c6"] as const) {
      const graph: FlowGraph = {
        targetId,
        nodes: [{ id: "u_bad", type: "uart_node", data: { uartPort: 2, baudRate: 115200 } }],
        edges: [],
      };
      const code = generateFirmware(graph).files.map((f) => f.content).join("\n");
      expect(code).toContain("HardwareSerial SerialPort_u_bad(1);");
      expect(code).not.toContain("(2)");
      expect(code).not.toContain("Serial2");
    }
  });

  it("supports plaintext mode and pinned Root CA on HTTPS OTA across ESP32-family boards", () => {
    const graph: FlowGraph = {
      targetId: "esp32c6",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "OpenLab", password: "PlainPassword99" } },
        {
          id: "ota_https",
          type: "ota_update",
          data: {
            otaMode: "http_ota",
            httpEndpoint: "https://ota.example.com/fw.bin",
            caCert: SYNTHETIC_CA_PEM,
            otaPassword: "unused",
          },
        },
      ],
      edges: [],
    };
    const plain = generateFirmware(graph, { obfuscateSecrets: false });
    expect(plain.isObfuscated).toBe(false);
    expect(plain.files.map((f) => f.content).join("\n")).toContain('const char* WIFI_PASS = "PlainPassword99";');
    expect(plain.files.map((f) => f.content).join("\n")).toContain("otaClient.setCACert(OTA_CA_CERT_ota_https);");
    expect(plain.files.map((f) => f.content).join("\n")).not.toContain("setInsecure()");
  });

  it("generates clean, board-safe firmware for all 3 new ESP32-S3/C3/C6 curated templates", () => {
    expect(ESP_FAMILY_TEMPLATES).toHaveLength(3);
    for (const tpl of ESP_FAMILY_TEMPLATES) {
      const res = generateFirmware(tpl.graph, { obfuscateSecrets: true });
      expect(res.files.map((f) => f.content).join("\n")).toContain("void setup()");
      expect(res.files.map((f) => f.content).join("\n")).toContain("void loop()");
      expect(res.files.map((f) => f.content).join("\n")).toContain(`(${tpl.targetId})`);
      if (tpl.targetId === "esp32c3") {
        expect(res.files.map((f) => f.content).join("\n")).toContain("esp_deep_sleep_enable_gpio_wakeup(");
        expect(res.files.map((f) => f.content).join("\n")).not.toContain("esp_sleep_enable_ext0_wakeup");
      }
      if (tpl.targetId === "esp32c6") {
        expect(res.files.map((f) => f.content).join("\n")).toContain("Serial1.begin(9600, SERIAL_8N1, 22, 23);");
        expect(res.files.map((f) => f.content).join("\n")).not.toContain("Serial2");
        expect(res.files.map((f) => f.content).join("\n")).toContain("(Core 0,");
      }
    }
  });
});
