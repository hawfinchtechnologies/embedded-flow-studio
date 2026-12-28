import { describe, expect, it } from "vitest";
import { generateFirmware } from "../services/codegen";
import type { SupportedEspTargetId } from "../services/codegen/target_profile";
import type { FlowGraph, FlowNode } from "../types/graph";

const NATIVE_USB_TARGETS: SupportedEspTargetId[] = ["esp32s3", "esp32c3", "esp32c6"];
const UART_BRIDGE_TARGETS: SupportedEspTargetId[] = ["esp32", "esp8266"];
const ALL_TARGETS: SupportedEspTargetId[] = [...NATIVE_USB_TARGETS, ...UART_BRIDGE_TARGETS];

function makeWifiNode(): FlowNode {
  return {
    id: "wifi_1",
    type: "wifi",
    position: { x: 0, y: 0 },
    data: { ssid: "PlantWiFi-Secret", password: "SuperSecretWifiPass99!" },
  };
}

function makeMqttPubNode(): FlowNode {
  return {
    id: "mqtt_pub_1",
    type: "mqtt_pub",
    position: { x: 240, y: 0 },
    data: { broker: "broker.emqx.io", port: 1883, topic: "plant/line1/status" },
  };
}

function makeMqttTlsNode(): FlowNode {
  return {
    id: "mqtt_tls_1",
    type: "mqtt_tls",
    position: { x: 240, y: 0 },
    data: {
      broker: "iot.example.com",
      tlsPort: 8883,
      topic: "plant/line1/tls",
      caCert: "-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END CERTIFICATE-----",
    },
  };
}

function makeWebServerNode(): FlowNode {
  return {
    id: "web_1",
    type: "web_server",
    position: { x: 240, y: 0 },
    data: { webPort: 80, enableRestApi: true },
  };
}

function buildGraph(targetId: SupportedEspTargetId, nodes: FlowNode[]): FlowGraph {
  return { targetId, nodes, edges: [] };
}

describe("Issue #31: ESP32-S3/C3/C6 USB CDC serial wait and Wi-Fi IP status reporting", () => {
  it.each(NATIVE_USB_TARGETS)(
    "emits bounded 3000ms USB CDC startup wait and delay(200) on %s",
    (targetId) => {
      const code = generateFirmware(buildGraph(targetId, [makeWifiNode()])).files.map((f) => f.content).join("\n");

      expect(code).toContain("Serial.begin(115200);");
      expect(code).toContain("unsigned long serialWaitStart = millis();");
      expect(code).toContain("while (!Serial && (millis() - serialWaitStart) < 3000UL)");
      expect(code).toContain("delay(200);");
      expect(code).not.toMatch(/while\s*\(\s*!Serial\s*\)\s*[;{]/);
    }
  );

  it.each(NATIVE_USB_TARGETS)(
    "emits logWifiStatus() and Serial Monitor attach rising-edge re-announcement on %s",
    (targetId) => {
      const code = generateFirmware(buildGraph(targetId, [makeWifiNode(), makeMqttPubNode()])).files.map((f) => f.content).join("\n");

      expect(code).toContain("bool wifiWasConnected = false;");
      expect(code).toContain("bool lastSerialAttached = false;");
      expect(code).toContain("void logWifiStatus()");
      expect(code).toContain(
        'Serial.printf("\\n[WIFI] Connected! IP: %s (RSSI: %d dBm)\\n", WiFi.localIP().toString().c_str(), (int)WiFi.RSSI());'
      );
      expect(code).toContain("lastSerialAttached = (bool)Serial;");
      expect(code).toContain("bool serialAttachedNow = (bool)Serial;");
      expect(code).toContain("if (serialAttachedNow && !lastSerialAttached)");
      expect(code).toContain("lastSerialAttached = serialAttachedNow;");
    }
  );

  it.each(ALL_TARGETS)(
    "emits loop() Wi-Fi transition logging and reconnect across wifi-only, mqtt_pub, mqtt_tls, and web_server on %s",
    (targetId) => {
      const scenarios: FlowNode[][] = [
        [makeWifiNode()],
        [makeWifiNode(), makeMqttPubNode()],
        [makeWifiNode(), makeMqttTlsNode()],
        [makeWifiNode(), makeWebServerNode()],
      ];

      for (const nodes of scenarios) {
        const code = generateFirmware(buildGraph(targetId, nodes)).files.map((f) => f.content).join("\n");
        expect(code).toContain("void logWifiStatus()");
        expect(code).toContain("bool wifiNowConnected = (WiFi.status() == WL_CONNECTED);");
        expect(code).toContain("if (wifiNowConnected != wifiWasConnected)");
        expect(code).toContain('Serial.println("[WIFI] Reconnecting...");');
        expect(code).toContain("WiFi.reconnect();");
      }
    }
  );

  it("supports both obfuscated and plaintext Wi-Fi modes without leaking secrets when obfuscated", () => {
    const graph = buildGraph("esp32s3", [makeWifiNode(), makeMqttPubNode()]);

    const obfuscated = generateFirmware(graph, { obfuscateSecrets: true }).files.map((f) => f.content).join("\n");
    expect(obfuscated).toContain("void logWifiStatus()");
    expect(obfuscated).toContain("OBF_WIFI_SSID");
    expect(obfuscated).toContain("OBF_WIFI_PASS");
    expect(obfuscated).not.toContain("PlantWiFi-Secret");
    expect(obfuscated).not.toContain("SuperSecretWifiPass99!");

    const plaintext = generateFirmware(graph, { obfuscateSecrets: false }).files.map((f) => f.content).join("\n");
    expect(plaintext).toContain("void logWifiStatus()");
    expect(plaintext).toContain('const char* WIFI_SSID = "PlantWiFi-Secret";');
    expect(plaintext).toContain('const char* WIFI_PASS = "SuperSecretWifiPass99!";');
  });

  it.each(ALL_TARGETS)(
    "includes Wi-Fi IP and RSSI in MQTT and MQTT-TLS connection success logs on %s",
    (targetId) => {
      const mqttCode = generateFirmware(buildGraph(targetId, [makeWifiNode(), makeMqttPubNode()])).files.map((f) => f.content).join("\n");
      expect(mqttCode).toContain(
        'Serial.printf("[MQTT] Connected to broker successfully! (IP: %s, RSSI: %d dBm)\\n", WiFi.localIP().toString().c_str(), (int)WiFi.RSSI());'
      );

      const tlsCode = generateFirmware(buildGraph(targetId, [makeWifiNode(), makeMqttTlsNode()])).files.map((f) => f.content).join("\n");
      expect(tlsCode).toContain("WiFi.localIP().toString().c_str(), (int)WiFi.RSSI()");
      if (targetId === "esp8266") {
        expect(tlsCode).toContain("[MQTT_TLS] BearSSL verified TLS session established! (IP: %s, RSSI: %d dBm)");
      } else {
        expect(tlsCode).toContain("[MQTT_TLS] Secure mutual TLS session established! (IP: %s, RSSI: %d dBm)");
      }
    }
  );

  it.each(UART_BRIDGE_TARGETS)(
    "does not emit USB CDC wait or lastSerialAttached tracking on UART-bridge target %s",
    (targetId) => {
      const code = generateFirmware(buildGraph(targetId, [makeWifiNode(), makeMqttPubNode()])).files.map((f) => f.content).join("\n");

      expect(code).toContain("Serial.begin(115200);\n  delay(500);");
      expect(code).not.toContain("serialWaitStart");
      expect(code).not.toContain("lastSerialAttached");
      expect(code).not.toContain("serialAttachedNow");
    }
  );

  it.each(ALL_TARGETS)(
    "omits Wi-Fi helpers and globals when no wifi node is present on %s",
    (targetId) => {
      const code = generateFirmware(buildGraph(targetId, [makeMqttPubNode()])).files.map((f) => f.content).join("\n");

      expect(code).not.toContain("setupWifi");
      expect(code).not.toContain("logWifiStatus");
      expect(code).not.toContain("wifiWasConnected");
      expect(code).not.toContain("lastSerialAttached");
    }
  );

  it("keeps esp8266 free of ESP32-only symbols and preserves WiFi.persistent(false)", () => {
    const code = generateFirmware(buildGraph("esp8266", [makeWifiNode(), makeMqttPubNode(), makeMqttTlsNode()])).files.map((f) => f.content).join("\n");

    expect(code).toContain("#include <ESP8266WiFi.h>");
    expect(code).toContain("WiFi.persistent(false);");
    expect(code).not.toContain("#include <WiFi.h>");
    expect(code).not.toContain("#include <WiFiClientSecure.h>");
    expect(code).not.toContain("Serial2");
    expect(code).not.toContain("serialWaitStart");
    expect(code).not.toContain("lastSerialAttached");
  });
});
