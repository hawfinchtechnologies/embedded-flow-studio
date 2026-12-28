import { describe, it, expect } from "vitest";
import { generateEsp32Firmware } from "../services/codegen";
import type { FlowGraph } from "../types/graph";

describe("Partial Nodes Codegen — Comms & Telemetry (web_server, ble_notify, mqtt_tls, proc_stats, lora_p2p, uart_node, mqtt_sub)", () => {
  it("generates web_server with HTML/JSON telemetry escaping, /api/toggle, and web_trigger routing", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "wifi_1", type: "wifi", data: { ssid: "EdgeNet", password: "pw" } },
        { id: "adc_1", type: "adc_in", data: { adcPin: 34 } },
        {
          id: "web_1",
          type: "web_server",
          data: { webPort: 8080, webTitle: 'Line <A> & "B"', enableRestApi: true },
        },
        { id: "do_1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "adc_1", sourceHandle: "voltage", target: "web_1", targetHandle: "telemetry" },
        { id: "e2", source: "web_1", sourceHandle: "web_trigger", target: "do_1" },
      ],
    };

    const code = generateEsp32Firmware(graph, { obfuscateSecrets: true }).files.map((f) => f.content).join("\n");
    expect(code).toContain("WebServer webServer(8080);");
    expect(code).toContain("String htmlEscapeWeb(const char* src)");
    expect(code).toContain("String jsonEscapeWeb(const char* src)");
    expect(code).toContain("Latest Telemetry");
    expect(code).toContain('\\"telemetry\\":\\"" + jsonEscapeWeb(webLatestTelemetry)');
    expect(code).toContain("void handleApiToggle()");
    expect(code).toContain('webServer.on("/api/toggle", handleApiToggle);');
    expect(code).toContain("Toggle / Trigger");
    expect(code).toContain("if (webTriggerPending)");
    expect(code).toContain("digitalWrite(PIN_DO_1, gpioOutVal ? HIGH : LOW);");
    expect(code).toContain("updateWebTelemetry(");
  });

  it("generates ble_notify with spinlock RX write dispatch and notifyIntervalMs throttling", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        {
          id: "ble_1",
          type: "ble_notify",
          data: {
            deviceName: "SensorBLE",
            notifyOnChange: true,
            notifyIntervalMs: 250,
          },
        },
        { id: "oled_1", type: "oled_display", data: { displayTitle: "BLE" } },
        { id: "do_1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "ble_1", sourceHandle: "write", target: "oled_1", targetHandle: "line_1" },
        { id: "e2", source: "ble_1", sourceHandle: "write", target: "do_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("static portMUX_TYPE bleMux_ble_1 = portMUX_INITIALIZER_UNLOCKED;");
    expect(code).toContain("volatile bool bleWriteEvent_ble_1 = false;");
    expect(code).toContain("unsigned long bleLastNotifyMs_ble_1 = 0;");
    expect(code).toContain("portENTER_CRITICAL(&bleMux_ble_1);");
    expect(code).toContain("bleNow - bleLastNotifyMs_ble_1 < 250UL");
    expect(code).toContain("if (bleWriteEvent_ble_1)");
    expect(code).toContain("setOledLine1_oled_1(bleRxMsg);");
    expect(code).toContain("digitalWrite(PIN_DO_1, gpioOutVal ? HIGH : LOW);");
  });

  it("generates mqtt_tls with obfuscated credentials, safe PEM delimiter, QoS, received callback, and trigger + cached payload", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "tmr_1", type: "interval_timer", data: { intervalMs: 5000 } },
        { id: "adc_1", type: "adc_in", data: { adcPin: 34 } },
        {
          id: "tls_1",
          type: "mqtt_tls",
          data: {
            broker: "secret.iot.example.com",
            tlsPort: 8883,
            topic: "plant/secure/cmd",
            qos: 1,
            mqttUsername: "tls_user",
            mqttPassword: "tls_secret_password",
            clientId: "edge-01",
            caCert: '-----BEGIN CERTIFICATE-----\nFAKE)EOF"CERT\n-----END CERTIFICATE-----',
          },
        },
        { id: "oled_rx", type: "oled_display", data: { displayTitle: "TLS" } },
      ],
      edges: [
        { id: "e1", source: "adc_1", sourceHandle: "voltage", target: "tls_1", targetHandle: "payload" },
        { id: "e2", source: "tmr_1", sourceHandle: "trigger", target: "tls_1", targetHandle: "trigger" },
        { id: "e3", source: "tls_1", sourceHandle: "received", target: "oled_rx", targetHandle: "line_1" },
      ],
    };

    const code = generateEsp32Firmware(graph, { obfuscateSecrets: true }).files.map((f) => f.content).join("\n");
    expect(code).toContain("static const uint8_t MASK_KEY");
    expect(code).toContain("String deobfuscateSecret(");
    expect(code).toContain("OBF_MQTT_TLS_BROKER_tls_1[]");
    expect(code).toContain("OBF_MQTT_TLS_PASS_tls_1[]");
    expect(code).toContain("String mqttTlsBrokerHost_tls_1;");
    expect(code).not.toContain("tls_secret_password");
    expect(code).not.toContain("secret.iot.example.com");
    expect(code).toContain('R"PEM(');
    expect(code).toContain("mqttTlsClient_tls_1.setCallback(onMqttTlsMsg_tls_1);");
    expect(code).toContain("mqttTlsClient_tls_1.subscribe(subTopic.c_str(), 1);");
    expect(code).toContain("cacheMqttTlsPayload_tls_1(");
    expect(code).toContain("triggerMqttTlsPublish_tls_1();");
    expect(code).toContain("if (mqttTlsTriggerPending_tls_1)");
    expect(code).toContain("if (mqttTlsRxPending_tls_1)");
    expect(code).toContain("setOledLine1_oled_rx(mqttTlsRxBuf_tls_1);");
  });

  it("generates proc_stats honoring metric toggles with zero unused locals and multi-target stats routing", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        {
          id: "stats_a",
          type: "proc_stats",
          data: { intervalMs: 1500, includeTemp: false, includeHeap: true, includeUptime: false },
        },
        {
          id: "stats_b",
          type: "proc_stats",
          data: { intervalMs: 3000, includeTemp: true, includeHeap: false, includeUptime: true },
        },
        { id: "oled_1", type: "oled_display", data: { displayTitle: "Health" } },
        { id: "ble_1", type: "ble_notify", data: { deviceName: "HealthBLE" } },
        { id: "web_1", type: "web_server", data: { webPort: 80 } },
      ],
      edges: [
        { id: "e1", source: "stats_a", sourceHandle: "stats", target: "oled_1", targetHandle: "line_1" },
        { id: "e2", source: "stats_a", sourceHandle: "stats", target: "web_1", targetHandle: "telemetry" },
        { id: "e3", source: "stats_b", sourceHandle: "stats", target: "ble_1", targetHandle: "notify" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("lastTelemetry_stats_a");
    expect(code).toContain("lastTelemetry_stats_b");
    expect(code).not.toContain("cpuTempC_stats_a");
    expect(code).toContain("freeHeap_stats_a");
    expect(code).not.toContain("uptimeSec_stats_a");
    expect(code).toContain("cpuTempC_stats_b");
    expect(code).not.toContain("freeHeap_stats_b");
    expect(code).toContain("uptimeSec_stats_b");
    expect(code).toContain("setOledLine1_oled_1(statsPayload_stats_a);");
    expect(code).toContain("updateWebTelemetry(statsPayload_stats_a);");
    expect(code).toContain("notifyBle_ble_1(statsPayload_stats_b);");
  });

  it("generates lora_p2p rssi/snr outputs and trigger + cached tx payload", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "tmr_tx", type: "interval_timer", data: { intervalMs: 2000 } },
        { id: "adc_tx", type: "adc_in", data: { adcPin: 34 } },
        { id: "lora_1", type: "lora_p2p", data: { frequencyMhz: 868.0, spreadingFactor: 9 } },
        { id: "oled_1", type: "oled_display", data: { displayTitle: "LoRa" } },
        { id: "th_rssi", type: "threshold", data: { operator: "<", threshold: -100 } },
        { id: "do_weak", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "adc_tx", target: "lora_1", targetHandle: "tx" },
        { id: "e2", source: "tmr_tx", sourceHandle: "trigger", target: "lora_1", targetHandle: "trigger" },
        { id: "e3", source: "lora_1", sourceHandle: "rx", target: "oled_1", targetHandle: "line_1" },
        { id: "e4", source: "lora_1", sourceHandle: "rssi", target: "th_rssi" },
        { id: "e5", source: "lora_1", sourceHandle: "snr", target: "oled_1", targetHandle: "line_2" },
        { id: "e6", source: "th_rssi", target: "do_weak" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("cacheLoRaTx_lora_1(");
    expect(code).toContain("triggerLoRaTx_lora_1();");
    expect(code).toContain("if (loraTxTriggerPending_lora_1)");
    expect(code).toContain("setOledLine1_oled_1(loraRxBuf_lora_1);");
    expect(code).toContain("((float)loraRssi_lora_1)");
    expect(code).toContain("loraSnr_lora_1");
  });

  it("generates uart_node honoring uartMode (rx/tx/rxtx), custom delimiter, and explicit NUL termination", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "uart_tx", type: "uart_node", data: { uartPort: 1, uartMode: "tx", delimiter: ";" } },
        { id: "uart_rx", type: "uart_node", data: { uartPort: 2, uartMode: "rx", delimiter: "|" } },
        { id: "oled_1", type: "oled_display", data: { displayTitle: "UART" } },
      ],
      edges: [
        { id: "e1", source: "uart_rx", sourceHandle: "rx", target: "oled_1", targetHandle: "line_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain('SerialPort_uart_tx.print(";");');
    expect(code).not.toContain("if (pollUartRx_uart_tx())");
    expect(code).toContain("Node configured RX-only; TX skipped.");
    expect(code).toContain("if (c == '|')");
    expect(code).toContain("uartLastLine_uart_rx[sizeof(uartLastLine_uart_rx) - 1] = '\\0';");
    expect(code).toContain("if (pollUartRx_uart_rx())");
    expect(code).toContain("setOledLine1_oled_1(uartLastLine_uart_rx);");
  });

  it("generates mqtt_sub with millis() now, trigger pulse routing, and generalized downstream delegation", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "wifi_1", type: "wifi", data: { ssid: "Net", password: "pw" } },
        { id: "sub_1", type: "mqtt_sub", data: { broker: "broker.emqx.io", topic: "cmd/all" } },
        { id: "oled_1", type: "oled_display", data: { displayTitle: "Cmd" } },
        { id: "ble_1", type: "ble_notify", data: { deviceName: "CmdBLE" } },
        { id: "rate_1", type: "rate_limiter", data: { mode: "rate", minIntervalMs: 500 } },
        { id: "flt_1", type: "signal_filter", data: { filterType: "ema", alpha: 0.3 } },
        { id: "cnt_1", type: "counter", data: { maxCount: 10, stepValue: 1 } },
        { id: "lat_1", type: "latch", data: { initialState: false } },
        { id: "do_1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "sub_1", sourceHandle: "payload", target: "oled_1", targetHandle: "line_1" },
        { id: "e2", source: "sub_1", sourceHandle: "payload", target: "rate_1" },
        { id: "e3", source: "rate_1", target: "flt_1" },
        { id: "e4", source: "flt_1", target: "ble_1" },
        { id: "e5", source: "sub_1", sourceHandle: "trigger", target: "cnt_1", targetHandle: "step" },
        { id: "e6", source: "sub_1", sourceHandle: "trigger", target: "lat_1", targetHandle: "set" },
        { id: "e7", source: "lat_1", target: "do_1" },
      ],
    };

    const code = generateEsp32Firmware(graph, { obfuscateSecrets: false }).files.map((f) => f.content).join("\n");
    const cbStart = code.indexOf("void onMqttMessage(");
    const cbEnd = code.indexOf("void setupWifi()", cbStart);
    const cbBody = code.slice(cbStart, cbEnd);

    expect(cbBody).toContain("unsigned long now = millis();");
    expect(cbBody).toContain("setOledLine1_oled_1(msgBuf);");
    expect(cbBody).toContain("checkRateLimit_rate_1(now)");
    expect(cbBody).toContain("updateFilter_flt_1(");
    expect(cbBody).toContain("notifyBle_ble_1(");
    expect(cbBody).toContain("stepCounter_cnt_1(&ovf_cnt_1)");
    expect(cbBody).toContain("setLatch_lat_1();");
    expect(cbBody).toContain("digitalWrite(PIN_DO_1, gpioOutVal ? HIGH : LOW);");
  });

  it("omits CLIENT_CERT and CLIENT_KEY when mqtt_tls mTLS is half-configured", () => {
    const certOnly: FlowGraph = {
      targetId: "esp32",
      nodes: [
        {
          id: "tls_cert",
          type: "mqtt_tls",
          data: {
            broker: "iot.example.com",
            clientCert: "-----BEGIN CERTIFICATE-----\nONLYCERT\n-----END CERTIFICATE-----",
            clientKey: "   ",
          },
        },
      ],
      edges: [],
    };
    const keyOnly: FlowGraph = {
      targetId: "esp32",
      nodes: [
        {
          id: "tls_key",
          type: "mqtt_tls",
          data: {
            broker: "iot.example.com",
            clientCert: "",
            clientKey: "-----BEGIN PRIVATE KEY-----\nONLYKEY\n-----END PRIVATE KEY-----",
          },
        },
      ],
      edges: [],
    };

    const certCode = generateEsp32Firmware(certOnly).files.map((f) => f.content).join("\n");
    expect(certCode).not.toContain("CLIENT_CERT_tls_cert");
    expect(certCode).not.toContain("CLIENT_KEY_tls_cert");
    expect(certCode).not.toContain("setCertificate(");
    expect(certCode).not.toContain("setPrivateKey(");

    const keyCode = generateEsp32Firmware(keyOnly).files.map((f) => f.content).join("\n");
    expect(keyCode).not.toContain("CLIENT_CERT_tls_key");
    expect(keyCode).not.toContain("CLIENT_KEY_tls_key");
    expect(keyCode).not.toContain("setCertificate(");
    expect(keyCode).not.toContain("setPrivateKey(");
  });

  it("omits /api/toggle route and Toggle / Trigger button when web_server disables REST with no outgoing edges", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "wifi_1", type: "wifi", data: { ssid: "EdgeNet", password: "pw" } },
        { id: "web_ro", type: "web_server", data: { webPort: 80, enableRestApi: false } },
      ],
      edges: [],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).not.toContain("/api/toggle");
    expect(code).not.toContain("Toggle / Trigger");
    expect(code).not.toContain("handleApiToggle");
  });
});
