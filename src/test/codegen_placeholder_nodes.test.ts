import { describe, it, expect } from "vitest";
import { generateEsp32Firmware } from "../services/codegen";
import { createDefaultNodeData } from "../store/flowDefaults";
import { executeSimulationTick } from "../components/simulation/nodeSimulators";
import type { FlowGraph } from "../types/graph";

describe("Placeholder Nodes Codegen — rtos_task, deep_sleep, esp_now, ota_update, modbus_tcp", () => {
  it("generates real core-pinned rtos_task with enable gate, tick execution after publishMqtt, and suppressed autonomous ADC", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "wifi_1", type: "wifi", data: { ssid: "PlantNet", password: "secret" } },
        { id: "di_en", type: "gpio_in", data: { pin: 4, pull: "up" } },
        {
          id: "rtos_1",
          type: "rtos_task",
          data: { coreId: 0, taskName: 'Fast"Worker', stackSize: 8192, priority: 3, taskDelayMs: 25 },
        },
        { id: "adc_1", type: "adc_in", data: { adcPin: 34, samplesAvg: 4 } },
        { id: "pub_1", type: "mqtt_pub", data: { broker: "broker.emqx.io", port: 1883, topic: "plant/adc" } },
      ],
      edges: [
        { id: "e1", source: "di_en", target: "rtos_1", targetHandle: "enable" },
        { id: "e2", source: "rtos_1", sourceHandle: "tick", target: "adc_1" },
        { id: "e3", source: "adc_1", target: "pub_1" },
      ],
    };

    const code = generateEsp32Firmware(graph, { obfuscateSecrets: true }).files.map((f) => f.content).join("\n");
    expect(code).toContain("#include <freertos/FreeRTOS.h>");
    expect(code).toContain("#include <freertos/task.h>");
    expect(code).toContain("volatile bool rtos_1_taskEnabled = false;");
    expect(code).toContain("rtos_1_taskEnabled = (raw_di_en);");
    expect(code).toContain("(void)pvParameters;");
    expect(code).toContain('\\"Worker');
    expect(code).toContain("xTaskCreatePinnedToCore(");
    expect(code).toContain("float adcVolt_adc_1 = readAdcVoltage_adc_1();");
    expect(code).toContain("publishMqtt_pub_1(");
    expect(code).not.toContain("lastAdcPoll_adc_1");
    expect(code).not.toContain("temperatureRead()");
    // Task loop MUST be declared AFTER publishMqtt_pub_1
    expect(code.indexOf("bool publishMqtt_pub_1(")).toBeGreaterThan(-1);
    expect(code.indexOf("void rtos_1_taskLoop(")).toBeGreaterThan(code.indexOf("bool publishMqtt_pub_1("));
  });

  it("generates deep and light sleep with wakePin/wakeLevel, triggered MQTT flush, standalone sleep, and safe %llu cast", () => {
    const triggeredGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "adc_batt", type: "adc_in", data: { adcPin: 34 } },
        { id: "th_low", type: "threshold", data: { operator: "<", threshold: 3.2 } },
        { id: "tmr_sleep", type: "interval_timer", data: { intervalMs: 10000 } },
        { id: "pub_batt", type: "mqtt_pub", data: { broker: "broker.emqx.io", topic: "batt/low" } },
        {
          id: "pwr_deep",
          type: "deep_sleep",
          data: { sleepMode: "deep", sleepSeconds: 120, wakePin: 33, wakeLevel: "HIGH" },
        },
      ],
      edges: [
        { id: "e1", source: "adc_batt", target: "th_low" },
        { id: "e2", source: "th_low", target: "pwr_deep", targetHandle: "trigger" },
        { id: "e3", source: "tmr_sleep", sourceHandle: "trigger", target: "pwr_deep", targetHandle: "trigger" },
      ],
    };

    const deepCode = generateEsp32Firmware(triggeredGraph).files.map((f) => f.content).join("\n");
    expect(deepCode).toContain("#include <esp_sleep.h>");
    expect(deepCode).toContain("const gpio_num_t WAKEUP_GPIO_PIN_pwr_deep = (gpio_num_t)33;");
    expect(deepCode).toContain("const int WAKEUP_PIN_LEVEL_pwr_deep = 1;");
    expect(deepCode).toContain("esp_sleep_enable_ext0_wakeup(WAKEUP_GPIO_PIN_pwr_deep, WAKEUP_PIN_LEVEL_pwr_deep);");
    expect(deepCode).toContain("(unsigned long long)(SLEEP_DURATION_US_pwr_deep / 1000000ULL)");
    expect(deepCode).toContain("requestSleep_pwr_deep();");
    expect(deepCode).toContain("if (sleepRequested_pwr_deep)");
    expect(deepCode).toContain("mqttClient.loop();");
    expect(deepCode).toContain("esp_deep_sleep_start();");

    const lightStandalone: FlowGraph = {
      targetId: "esp32",
      nodes: [{ id: "pwr_light", type: "deep_sleep", data: { sleepMode: "light", sleepSeconds: 15 } }],
      edges: [],
    };
    const lightCode = generateEsp32Firmware(lightStandalone).files.map((f) => f.content).join("\n");
    expect(lightCode).toContain("esp_light_sleep_start();");
    expect(lightCode).toContain("enterPowerSaveSleep_pwr_light();");
    expect(lightCode).not.toContain("if (sleepRequested_pwr_light)");
  });

  it("generates Core 2/3 & IDF 5.5+ safe esp_now with spinlock RX mailbox, unicast filtering, broadcast, and receiver guard", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "adc_s", type: "adc_in", data: { adcPin: 34 } },
        {
          id: "esp_uni",
          type: "esp_now",
          data: { espNowRole: "both", peerMac: "AA:BB:CC:DD:EE:01", channel: 6 },
        },
        {
          id: "esp_rx",
          type: "esp_now",
          data: { espNowRole: "receiver", peerMac: "FF:FF:FF:FF:FF:FF", channel: 6 },
        },
        { id: "do_rx", type: "gpio_out", data: { pin: 2 } },
        { id: "oled_rx", type: "oled_display", data: { displayTitle: "RX" } },
      ],
      edges: [
        { id: "e1", source: "adc_s", target: "esp_uni", targetHandle: "payload" },
        { id: "e2", source: "esp_uni", sourceHandle: "received", target: "do_rx" },
        { id: "e3", source: "esp_rx", sourceHandle: "received", target: "oled_rx", targetHandle: "line_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("#include <esp_wifi.h>");
    expect(code).toContain("static portMUX_TYPE espNowMux = portMUX_INITIALIZER_UNLOCKED;");
    expect(code).toContain('char espNowRxBuf[251] = "";');
    expect(code).not.toContain("char msg[len + 1]");
    expect(code).toContain("ESP_ARDUINO_VERSION_MAJOR >= 3");
    expect(code).toContain("ESP_IDF_VERSION_MAJOR == 5 && ESP_IDF_VERSION_MINOR >= 5");
    expect(code).toContain("sendEspNow_esp_uni(");
    expect(code).toContain("memcmp(espNowSenderMac, PEER_MAC_esp_uni, 6) == 0");
    expect(code).toContain("setOledLine1_oled_rx(espNowMsg);");
    expect(code).toContain("Node configured as RECEIVER; TX skipped.");
    expect(code).not.toContain("PEER_MAC_esp_rx, 6) == 0");
    expect(code).not.toContain("esp_now_is_peer_exist(PEER_MAC_esp_rx)");
  });

  it("generates arduino_ota with obfuscated password and http_ota (HTTP/HTTPS, triggered & autonomous) with status routing", () => {
    const arduinoOtaGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        {
          id: "ota_lan",
          type: "ota_update",
          data: { otaMode: "arduino_ota", otaPort: 3232, otaPassword: "top-secret-ota" },
        },
        { id: "oled_st", type: "oled_display", data: { displayTitle: "OTA" } },
      ],
      edges: [{ id: "e1", source: "ota_lan", sourceHandle: "status", target: "oled_st", targetHandle: "line_1" }],
    };
    const lanCode = generateEsp32Firmware(arduinoOtaGraph, { obfuscateSecrets: true }).files.map((f) => f.content).join("\n");
    expect(lanCode).toContain("static const uint8_t MASK_KEY");
    expect(lanCode).toContain("OBF_OTA_PASS_ota_lan[]");
    expect(lanCode).not.toContain("top-secret-ota");
    expect(lanCode).toContain('setOtaStatus_ota_lan("FLASHING")');
    expect(lanCode).toContain('setOtaStatus_ota_lan("COMPLETE")');
    expect(lanCode).toContain("if (otaStatusDirty_ota_lan)");
    expect(lanCode).toContain("setOledLine1_oled_st(otaStatus_ota_lan);");

    const wifiOtaCode = generateEsp32Firmware({
      targetId: "esp32",
      nodes: [
        { id: "wifi_1", type: "wifi", data: { ssid: "Net", password: "pw" } },
        { id: "ota_lan", type: "ota_update", data: { otaMode: "arduino_ota", otaPort: 3232 } },
      ],
      edges: [],
    }).files.map((f) => f.content).join("\n");
    const setupIdx = wifiOtaCode.indexOf("void setup()");
    expect(wifiOtaCode.indexOf("setupWifi();", setupIdx)).toBeGreaterThan(-1);
    expect(wifiOtaCode.indexOf("ArduinoOTA.begin();", setupIdx)).toBeGreaterThan(
      wifiOtaCode.indexOf("setupWifi();", setupIdx)
    );

    const httpTriggeredGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "wifi_1", type: "wifi", data: { ssid: "Net", password: "pw" } },
        { id: "sub_cmd", type: "mqtt_sub", data: { broker: "broker.emqx.io", topic: "ota/check" } },
        { id: "tmr_ota", type: "interval_timer", data: { intervalMs: 60000 } },
        {
          id: "ota_https",
          type: "ota_update",
          data: { otaMode: "http_ota", httpEndpoint: "https://fw.example.com/app.bin" },
        },
        {
          id: "ota_auto",
          type: "ota_update",
          data: { otaMode: "http_ota", httpEndpoint: "http://192.168.1.50/app.bin", pollIntervalMs: 30000 },
        },
        { id: "pub_st", type: "mqtt_pub", data: { broker: "broker.emqx.io", topic: "ota/status" } },
      ],
      edges: [
        { id: "e1", source: "sub_cmd", target: "ota_https", targetHandle: "trigger" },
        { id: "e2", source: "tmr_ota", sourceHandle: "trigger", target: "ota_https", targetHandle: "trigger" },
        { id: "e3", source: "ota_https", sourceHandle: "status", target: "pub_st" },
      ],
    };
    const httpCode = generateEsp32Firmware(httpTriggeredGraph, { obfuscateSecrets: false }).files.map((f) => f.content).join("\n");
    expect(httpCode).toContain("#include <HTTPUpdate.h>");
    expect(httpCode).toContain("#include <WiFiClientSecure.h>");
    expect(httpCode).toContain("otaClient.setInsecure();");
    expect(httpCode).toContain("triggerOtaCheck_ota_https();");
    expect(httpCode).toContain("checkHttpOtaUpdate_ota_https();");
    expect(httpCode).not.toContain("lastHttpOtaCheck_ota_https");
    expect(httpCode).toContain("lastHttpOtaCheck_ota_auto");
    expect(httpCode).toContain("checkHttpOtaUpdate_ota_auto();");
    expect(httpCode).toContain("publishMqtt_pub_st(otaStatus_ota_https);");
  });

  it("generates Modbus TCP client (FC03/FC06/FC16) and server with Core 2/3 accept guards and full handle routing", () => {
    const clientGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "wifi_1", type: "wifi", data: { ssid: "OT", password: "pw" } },
        { id: "tmr_mb", type: "interval_timer", data: { intervalMs: 1000 } },
        { id: "adc_sp", type: "adc_in", data: { adcPin: 34 } },
        {
          id: "mb_fc03",
          type: "modbus_tcp",
          data: { modbusTcpMode: "client", serverIp: "10.0.0.10", tcpPort: 502, unitId: 1, modbusFunction: 3, startAddress: 100, regCount: 4 },
        },
        {
          id: "mb_fc06",
          type: "modbus_tcp",
          data: { modbusTcpMode: "client", serverIp: "10.0.0.11", tcpPort: 502, unitId: 2, modbusFunction: 6, startAddress: 10, regCount: 1 },
        },
        {
          id: "mb_fc16",
          type: "modbus_tcp",
          data: { modbusTcpMode: "client", serverIp: "10.0.0.12", tcpPort: 502, unitId: 3, modbusFunction: 16, startAddress: 20, regCount: 3 },
        },
        { id: "map_1", type: "math_map", data: { inMin: 0, inMax: 1000, outMin: 0, outMax: 100 } },
        { id: "pub_mb", type: "mqtt_pub", data: { broker: "10.0.0.2", topic: "scada/regs" } },
        { id: "sd_mb", type: "spi_device", data: { sdFileName: "/mb.csv" } },
        { id: "led_link", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "tmr_mb", sourceHandle: "trigger", target: "mb_fc03", targetHandle: "trigger" },
        { id: "e2", source: "adc_sp", target: "mb_fc06", targetHandle: "writeVal" },
        { id: "e3", source: "adc_sp", target: "mb_fc16", targetHandle: "writeVal" },
        { id: "e4", source: "mb_fc03", sourceHandle: "reg0", target: "map_1" },
        { id: "e5", source: "mb_fc03", sourceHandle: "registersJson", target: "pub_mb" },
        { id: "e6", source: "mb_fc03", sourceHandle: "registersJson", target: "sd_mb" },
        { id: "e7", source: "mb_fc03", sourceHandle: "connected", target: "led_link" },
      ],
    };

    const clientCode = generateEsp32Firmware(clientGraph).files.map((f) => f.content).join("\n");
    expect(clientCode).toContain("triggerModbusTcp_mb_fc03();");
    expect(clientCode).not.toContain("lastModbusTcpPoll_mb_fc03");
    expect(clientCode).toContain("setModbusTcpWriteVal_mb_fc06(");
    expect(clientCode).toContain("setModbusTcpWriteVal_mb_fc16(");
    expect(clientCode).toContain("resp[7] == 0x03");
    expect(clientCode).toContain("resp[7] == 0x06");
    expect(clientCode).toContain("uint8_t req[13 + 3 * 2];");
    expect(clientCode).toContain("resp[7] == 0x10");
    expect(clientCode).toContain("publishMqtt_pub_mb(mbJson_mb_fc03);");
    expect(clientCode).toContain("appendSdLog_sd_mb(mbJson_mb_fc03);");
    expect(clientCode).toContain("if (!mbConnInit_mb_fc03 || mbConnected_mb_fc03 != mbPrevConnected_mb_fc03)");
    expect(clientCode).not.toContain("char logBuf_mb_fc03[64];");
    const loopIdx = clientCode.indexOf("void loop()");
    expect(clientCode.indexOf("mbWritePending_mb_fc06 = false;", loopIdx)).toBeGreaterThan(-1);
    expect(clientCode.indexOf("pollModbusTcp_mb_fc06()", loopIdx)).toBeGreaterThan(
      clientCode.indexOf("mbWritePending_mb_fc06 = false;", loopIdx)
    );

    const serverGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "wifi_1", type: "wifi", data: { ssid: "OT", password: "pw" } },
        {
          id: "mb_srv",
          type: "modbus_tcp",
          data: { modbusTcpMode: "server", tcpPort: 502, unitId: 1, startAddress: 0, regCount: 8 },
        },
        { id: "do_srv", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [{ id: "e1", source: "mb_srv", sourceHandle: "connected", target: "do_srv" }],
    };

    const srvCode = generateEsp32Firmware(serverGraph).files.map((f) => f.content).join("\n");
    expect(srvCode).toContain("#include <WiFiServer.h>");
    expect(srvCode).toContain("WiFiServer mbServer_mb_srv(502);");
    expect(srvCode).toContain("mbServer_mb_srv.accept();");
    expect(srvCode).toContain("mbServer_mb_srv.available();");
    expect(srvCode).toContain("sendModbusTcpException_mb_srv(");
    expect(srvCode).toContain("serviceModbusTcpServer_mb_srv()");
  });

  it("provides accurate flowDefaults and live simulation values for all 5 nodes", () => {
    const rtosDef = createDefaultNodeData("rtos_task");
    expect(rtosDef.coreId).toBe(1);
    expect(rtosDef.taskName).toBe("WorkerTask");
    expect(rtosDef.taskDelayMs).toBe(50);

    const mbDef = createDefaultNodeData("modbus_tcp");
    expect(mbDef.modbusTcpMode).toBe("client");
    expect(mbDef.tcpPort).toBe(502);
    expect(mbDef.modbusFunction).toBe(3);

    const tick = executeSimulationTick({
      nodes: [
        { id: "di", type: "gpio_in", data: { pin: 4 } },
        { id: "rtos", type: "rtos_task", data: { taskDelayMs: 50 } },
        { id: "sleep", type: "deep_sleep", data: { sleepMode: "light", sleepSeconds: 30 } },
        { id: "now", type: "esp_now", data: { espNowRole: "both" } },
        { id: "ota", type: "ota_update", data: { otaMode: "http_ota" } },
        { id: "mb", type: "modbus_tcp", data: { regCount: 3 } },
      ],
      edges: [
        { id: "e1", source: "di", target: "rtos", targetHandle: "enable" },
        { id: "e2", source: "rtos", sourceHandle: "tick", target: "sleep", targetHandle: "trigger" },
        { id: "e3", source: "rtos", sourceHandle: "tick", target: "ota", targetHandle: "trigger" },
      ],
      mockInputs: { di: { state: true }, now: { received: "HELLO" }, mb: { reg0: 420 } },
      prevNodeValues: {},
      tickCount: 2,
    });

    expect(tick.nodeValues.rtos.tick).toBe(true);
    expect(tick.nodeValues.sleep.sleeping).toBe(true);
    expect(tick.nodeValues.sleep.sleepMode).toBe("light");
    expect(tick.nodeValues.now.received).toBe("HELLO");
    expect(tick.nodeValues.ota.status).toBe("UP_TO_DATE");
    expect(tick.nodeValues.mb.reg0).toBe(420);
    expect(tick.nodeValues.mb.registersJson).toBe("[420,430,440]");
    expect(tick.nodeValues.mb.connected).toBe(true);
  });
});
