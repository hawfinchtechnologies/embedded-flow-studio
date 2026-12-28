import { describe, it, expect } from "vitest";
import { generateFirmware } from "../services/codegen";
import { ESP8266_TEMPLATES } from "../components/templates/esp8266Templates";
import type { FlowGraph } from "../types/graph";

const SYNTHETIC_CA_PEM = [
  "-----BEGIN CERTIFICATE-----",
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtestSyntheticRootCA",
  "-----END CERTIFICATE-----",
].join("\n");

const SYNTHETIC_CLIENT_CERT = [
  "-----BEGIN CERTIFICATE-----",
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtestSyntheticClient",
  "-----END CERTIFICATE-----",
].join("\n");

const SYNTHETIC_CLIENT_KEY = [
  "-----BEGIN PRIVATE KEY-----",
  "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQTestSynthetic",
  "-----END PRIVATE KEY-----",
].join("\n");

const FORBIDDEN_ESP32_SYMBOLS = [
  "#include <WiFi.h>",
  "#include <WebServer.h>",
  "#include <ESPmDNS.h>",
  "#include <HTTPUpdate.h>",
  "#include <esp_now.h>",
  "#include <esp_wifi.h>",
  "#include <esp_sleep.h>",
  "#include <freertos/",
  "#include <BLEDevice.h>",
  "#include <HardwareSerial.h>",
  "ledcAttach",
  "ledcSetup",
  "ledcWrite",
  "Serial2",
  "temperatureRead",
  "ESP.getChipModel",
  "analogSetPinAttenuation",
  "portMUX_TYPE",
  "portENTER_CRITICAL",
  "FILE_APPEND",
  "INPUT_PULLDOWN)",
];

function buildFull33NodeEsp8266Graph(): FlowGraph {
  return {
    targetId: "esp8266",
    nodes: [
      { id: "w1", type: "wifi", data: { ssid: "ShopNet", password: "ShopSecretPassword" } },
      { id: "in1", type: "gpio_in", data: { pin: 4, pull: "up" } },
      { id: "in16", type: "gpio_in", data: { pin: 16, pull: "down" } },
      { id: "deb1", type: "debounce", data: { debounceMs: 40 } },
      { id: "out1", type: "gpio_out", data: { pin: 2 } },
      { id: "adc1", type: "adc_in", data: { adcPin: 17, voltageRef: 3.3, samplesAvg: 8 } },
      { id: "tmr1", type: "interval_timer", data: { intervalMs: 1000, startOnBoot: true } },
      { id: "flt1", type: "signal_filter", data: { filterType: "ema", alpha: 0.25 } },
      { id: "map1", type: "math_map", data: { inMin: 0, inMax: 3.3, outMin: 0, outMax: 1023, clamp: true } },
      { id: "thr1", type: "threshold", data: { operator: ">", threshold: 500 } },
      { id: "fmt1", type: "string_format", data: { inputCount: 1, template: '{"v":{{slot_0}}}', precision: 2 } },
      { id: "rl1", type: "rate_limiter", data: { mode: "rate", minIntervalMs: 500 } },
      { id: "pwm1", type: "pwm_out", data: { pin: 14, frequency: 1000, resolution: 10 } },
      { id: "i2c1", type: "i2c_sensor", data: { sensorType: "bmp280", i2cSda: 4, i2cScl: 5, i2cAddr: 0x76 } },
      { id: "oled1", type: "oled_display", data: { displayTitle: "ESP8266 Hub", i2cSda: 4, i2cScl: 5, i2cAddr: 0x3c } },
      { id: "uart1", type: "uart_node", data: { rxPin: 12, txPin: 13, baudRate: 9600, uartMode: "rxtx" } },
      { id: "gate1", type: "logic_gate", data: { gateType: "AND", inputCount: 2 } },
      { id: "lat1", type: "latch", data: { initialState: false } },
      { id: "cnt1", type: "counter", data: { maxCount: 100, stepValue: 1 } },
      { id: "mb1", type: "modbus_rtu", data: { slaveId: 1, functionCode: 3, registerAddr: 10, registerCount: 1, rxPin: 12, txPin: 13, dePin: 4, baudRate: 9600 } },
      { id: "lora1", type: "lora_p2p", data: { frequencyMhz: 868, spreadingFactor: 7, spiCsPin: 15, resetPin: 5, irqPin: 4 } },
      { id: "ota1", type: "ota_update", data: { otaMode: "arduino_ota", otaPort: 8266, otaPassword: "OtaSecretPassword" } },
      {
        id: "tls1",
        type: "mqtt_tls",
        data: {
          broker: "iot.example.com",
          tlsPort: 8883,
          topic: "esp8266/tls",
          caCert: SYNTHETIC_CA_PEM,
          clientCert: SYNTHETIC_CLIENT_CERT,
          clientKey: SYNTHETIC_CLIENT_KEY,
        },
      },
      { id: "sd1", type: "spi_device", data: { spiCsPin: 15, sdFileName: "/log.txt", maxFileSizeKb: 256 } },
      { id: "mbtcp1", type: "modbus_tcp", data: { modbusTcpMode: "server", tcpPort: 502, unitId: 1, regCount: 4 } },
      { id: "web1", type: "web_server", data: { webPort: 80, enableRestApi: true } },
      { id: "en1", type: "esp_now", data: { peerMac: "FF:FF:FF:FF:FF:FF", channel: 1, espNowRole: "both" } },
      { id: "pub1", type: "mqtt_pub", data: { broker: "broker.emqx.io", port: 1883, qos: 1 } },
      { id: "sub1", type: "mqtt_sub", data: { broker: "broker.emqx.io", port: 1883, qos: 0 } },
      { id: "je1", type: "json_extract", data: { jsonKey: "cmd" } },
      { id: "cc1", type: "custom_code", data: { returnType: "float", codeSnippet: "return in_val * 2.0f;" } },
      { id: "ps1", type: "proc_stats", data: { intervalMs: 2000, includeTemp: true, includeHeap: true, includeUptime: true } },
      { id: "slp1", type: "deep_sleep", data: { sleepMode: "deep", sleepSeconds: 120 } },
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
      { id: "e13", source: "thr1", target: "gate1", targetHandle: "in_0" },
      { id: "e14", source: "deb1", target: "gate1", targetHandle: "in_1" },
      { id: "e15", source: "gate1", target: "lat1" },
      { id: "e16", source: "lat1", target: "cnt1" },
      { id: "e17", source: "fmt1", target: "tls1" },
      { id: "e18", source: "fmt1", target: "sd1" },
      { id: "e19", source: "fmt1", target: "lora1" },
      { id: "e20", source: "fmt1", target: "uart1" },
    ],
  };
}

describe("ESP8266 Arduino Core 3.x Codegen (33/35 Nodes + 2 Clean Guards)", () => {
  it("generates complete ESP8266 Core 3.x firmware for all 33 supported nodes with ZERO ESP32-only symbols", () => {
    const res = generateFirmware(buildFull33NodeEsp8266Graph(), { obfuscateSecrets: true });
    const code = res.files.map((f) => f.content).join("\n");

    // ESP8266-native headers & runtime idioms
    expect(code).toContain("#include <ESP8266WiFi.h>");
    expect(code).toContain("WiFi.persistent(false);");
    expect(code).toContain("#include <ESP8266WebServer.h>");
    expect(code).toContain("#include <ESP8266mDNS.h>");
    expect(code).toContain("ESP8266WebServer webServer(80);");
    expect(code).toContain("MDNS.update();");
    expect(code).toContain("#include <espnow.h>");
    expect(code).toContain("#include <user_interface.h>");
    expect(code).toContain("esp_now_set_self_role(");
    expect(code).toContain("noInterrupts();");
    expect(code).toContain("interrupts();");
    expect(code).toContain("#include <WiFiClientSecureBearSSL.h>");
    expect(code).toContain("syncNtpClockForTls();");
    expect(code).toContain("BearSSL::X509List caCertList_tls1");
    expect(code).toContain("tlsClient_tls1.setBufferSizes(1024, 1024);");
    expect(code).toContain("tlsClient_tls1.setTrustAnchors(&caCertList_tls1);");
    expect(code).toContain("tlsClient_tls1.setClientRSACert(&clientCertList_tls1, &clientPrivKey_tls1);");
    expect(code).not.toContain("setInsecure()");
    expect(code).toContain("ESP.getResetReason()");
    expect(code).toContain("ESP.deepSleepMax()");
    expect(code).toContain("ESP.deepSleep(");
    expect(code).toContain("analogWriteFreq(PWM_FREQ_PWM1);");
    expect(code).toContain("analogWriteResolution(PWM_RES_PWM1);");
    expect(code).toContain("analogWrite(PIN_PWM_PWM1, (int)duty);");
    expect(code).toContain("/ 1023.0f");
    expect(code).toContain("updateTimer_tmr1(now);");
    expect(code).toContain("#include <SoftwareSerial.h>");
    expect(code).toContain("SoftwareSerial SerialPort_uart1(12, 13);");
    expect(code).toContain("SoftwareSerial modbusSer_mb1(12, 13);");
    expect(code).toContain("modbus_mb1.begin(1, modbusSer_mb1);");
    expect(code).toContain("SPI.begin();");
    expect(code).toContain('SD.open("/log.txt", FILE_WRITE)');
    expect(code).toContain('SD.remove("/log.txt.old")');
    expect(code).toContain("ESP.getChipId()");
    expect(code).toContain("pinMode(PIN_IN1, INPUT_PULLUP);");
    expect(code).toContain("pinMode(PIN_IN16, INPUT_PULLDOWN_16);");
    expect(code).toContain("ArduinoOTA.setPort(8266);");

    // Obfuscation active
    expect(code).toContain("OBF_WIFI_SSID");
    expect(code).toContain("OBF_OTA_PASS_ota1");
    expect(code).toContain("OBF_MQTT_TLS_BROKER_tls1");
    expect(code).not.toContain("ShopSecretPassword");
    expect(code).not.toContain("OtaSecretPassword");

    // Zero ESP32-only header/symbol leaks
    for (const forbidden of FORBIDDEN_ESP32_SYMBOLS) {
      expect(code, `ESP8266 sketch leaked forbidden ESP32 symbol: ${forbidden}`).not.toContain(forbidden);
    }
  });

  it("supports BearSSL HTTPS OTA with pinned Root CA and plaintext mode on ESP8266", () => {
    const graph: FlowGraph = {
      targetId: "esp8266",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "LabWiFi", password: "VisiblePassword42" } },
        {
          id: "ota_https",
          type: "ota_update",
          data: {
            otaMode: "http_ota",
            httpEndpoint: "https://ota.example.com/esp8266.bin",
            caCert: SYNTHETIC_CA_PEM,
            otaPassword: "unused",
          },
        },
      ],
      edges: [],
    };
    const res = generateFirmware(graph, { obfuscateSecrets: false });
    expect(res.files.map((f) => f.content).join("\n")).toContain("#include <ESP8266httpUpdate.h>");
    expect(res.files.map((f) => f.content).join("\n")).toContain("#include <WiFiClientSecureBearSSL.h>");
    expect(res.files.map((f) => f.content).join("\n")).toContain("BearSSL::X509List otaCaCertList_ota_https");
    expect(res.files.map((f) => f.content).join("\n")).toContain("otaClient.setTrustAnchors(&otaCaCertList_ota_https);");
    expect(res.files.map((f) => f.content).join("\n")).toContain("ESPhttpUpdate.update(otaClient, HTTP_OTA_URL_ota_https);");
    expect(res.files.map((f) => f.content).join("\n")).toContain('const char* WIFI_PASS = "VisiblePassword42";');
    expect(res.files.map((f) => f.content).join("\n")).not.toContain("setInsecure()");
    expect(res.files.map((f) => f.content).join("\n")).not.toContain("#include <HTTPUpdate.h>");
  });

  it("emits deterministic #error guard for ble_notify and rtos_task (including nested subflows)", () => {
    for (const badType of ["ble_notify", "rtos_task"] as const) {
      const topGraph: FlowGraph = {
        targetId: "esp8266",
        nodes: [{ id: "bad1", type: badType, data: {} }],
        edges: [],
      };
      const topRes = generateFirmware(topGraph);
      expect(topRes.files.map((f) => f.content).join("\n")).toContain(`#error "Node type '${badType}' is not supported on ESP8266`);
      expect(topRes.files.map((f) => f.content).join("\n")).not.toContain("<BLEDevice.h>");
      expect(topRes.files.map((f) => f.content).join("\n")).not.toContain("<freertos/");

      const subGraph: FlowGraph = {
        targetId: "esp8266",
        nodes: [
          {
            id: "sf",
            type: "subflow",
            data: { subflowNodes: [{ id: "nested_bad", type: badType, data: {} }], subflowEdges: [] },
          },
        ],
        edges: [],
      };
      const subRes = generateFirmware(subGraph);
      expect(subRes.files.map((f) => f.content).join("\n")).toContain(`#error "Node type '${badType}' is not supported on ESP8266`);
    }
  });

  it("supports ESP8266 light/modem sleep fallback and Modbus TCP client mode", () => {
    const graph: FlowGraph = {
      targetId: "esp8266",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "ShopNet", password: "Pass" } },
        { id: "mbc", type: "modbus_tcp", data: { modbusTcpMode: "client", serverIp: "192.168.1.50", tcpPort: 502, unitId: 1 } },
        { id: "slp_light", type: "deep_sleep", data: { sleepMode: "light", sleepSeconds: 15 } },
      ],
      edges: [],
    };
    const code = generateFirmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("#include <ESP8266WiFi.h>");
    expect(code).toContain("WiFi.forceSleepBegin();");
    expect(code).toContain("WiFi.forceSleepWake();");
    expect(code).toContain('mbClient_mbc.connect("192.168.1.50", 502)');
    for (const forbidden of FORBIDDEN_ESP32_SYMBOLS) {
      expect(code).not.toContain(forbidden);
    }
  });

  it("generates clean ESP8266 sketches and uses canonical edge handles for both curated ESP8266 templates", () => {
    const validSourceHandles: Record<string, string[]> = {
      interval_timer: ["trigger"],
      i2c_sensor: ["value", "json"],
      adc_in: ["voltage", "raw"],
      signal_filter: ["out"],
    };
    const validTargetHandles: Record<string, string[]> = {
      i2c_sensor: ["trigger"],
      oled_display: ["line_1", "line_2", "progress"],
      mqtt_pub: ["payload"],
      signal_filter: ["in"],
      deep_sleep: ["trigger"],
    };

    expect(ESP8266_TEMPLATES).toHaveLength(2);
    for (const tpl of ESP8266_TEMPLATES) {
      const nodeTypes = new Map(tpl.graph.nodes.map((n) => [n.id, n.type]));
      for (const edge of tpl.graph.edges) {
        const srcType = nodeTypes.get(edge.source);
        const tgtType = nodeTypes.get(edge.target);
        expect(edge.sourceHandle, `${tpl.id}:${edge.id} missing sourceHandle`).toBeTruthy();
        expect(edge.targetHandle, `${tpl.id}:${edge.id} missing targetHandle`).toBeTruthy();
        expect(edge.sourceHandle).not.toBe("val_1");
        expect(validSourceHandles[srcType ?? ""]).toContain(edge.sourceHandle);
        expect(validTargetHandles[tgtType ?? ""]).toContain(edge.targetHandle);
      }

      const code = generateFirmware(tpl.graph, { obfuscateSecrets: true }).files.map((f) => f.content).join("\n");
      expect(code).toContain("#include <ESP8266WiFi.h>");
      expect(code).toContain("void setup()");
      expect(code).toContain("void loop()");
      for (const forbidden of FORBIDDEN_ESP32_SYMBOLS) {
        expect(code).not.toContain(forbidden);
      }
    }
  });
});
