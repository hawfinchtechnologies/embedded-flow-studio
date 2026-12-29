import { describe, expect, it } from "vitest";
import {
  generateFirmware,
  getTargetProfile,
  resolveCodegenTarget,
  TARGET_PROFILES,
  type SupportedGenericTargetId,
} from "../services/codegen";
import { CURATED_TEMPLATES } from "../components/templates/templateData";
import type { FlowGraph } from "../types/graph";

const GENERIC_TARGETS: readonly SupportedGenericTargetId[] = ["rp2040", "stm32f401"];

const ESP_ONLY_TOKENS = [
  "#include <WiFi.h>",
  "#include <ESP8266WiFi.h>",
  "#include <esp_sleep.h>",
  "#include <freertos/FreeRTOS.h>",
  "#include <BLEDevice.h>",
  "#include <HardwareSerial.h>",
  "#include <FS.h>",
  "analogSetPinAttenuation",
  "temperatureRead()",
  "ESP.getChipModel()",
  "ESP.getFreeHeap()",
  "ESP.getCpuFreqMHz()",
  "ledcAttach",
  "ledcSetup",
  "xTaskCreatePinnedToCore",
];

function buildSupportedGenericGraph(targetId: SupportedGenericTargetId): FlowGraph {
  return {
    targetId,
    nodes: [
      { id: "in1", type: "gpio_in", position: { x: 0, y: 0 }, data: { pull: "up" } },
      { id: "deb1", type: "debounce", position: { x: 0, y: 0 }, data: { debounceMs: 50 } },
      { id: "out1", type: "gpio_out", position: { x: 0, y: 0 }, data: {} },
      { id: "adc1", type: "adc_in", position: { x: 0, y: 0 }, data: { samplesAvg: 8, voltageRef: 3.3 } },
      { id: "tmr1", type: "interval_timer", position: { x: 0, y: 0 }, data: { intervalMs: 500, startOnBoot: true } },
      { id: "flt1", type: "signal_filter", position: { x: 0, y: 0 }, data: { filterType: "ema", alpha: 0.25 } },
      { id: "map1", type: "math_map", position: { x: 0, y: 0 }, data: { inMin: 0, inMax: 3.3, outMin: 0, outMax: 255 } },
      { id: "thr1", type: "threshold", position: { x: 0, y: 0 }, data: { operator: ">", threshold: 100 } },
      { id: "pwm1", type: "pwm_out", position: { x: 0, y: 0 }, data: { frequency: 1000, resolution: 8 } },
      { id: "i2c1", type: "i2c_sensor", position: { x: 0, y: 0 }, data: { sensorType: "bmp280", i2cAddr: 0x76 } },
      { id: "oled1", type: "oled_display", position: { x: 0, y: 0 }, data: { displayTitle: "Bench", i2cAddr: 0x3c } },
      { id: "uart1", type: "uart_node", position: { x: 0, y: 0 }, data: { baudRate: 9600 } },
      { id: "mb1", type: "modbus_rtu", position: { x: 0, y: 0 }, data: { slaveId: 1, functionCode: 3, registerAddr: 10, registerCount: 1 } },
      { id: "lora1", type: "lora_p2p", position: { x: 0, y: 0 }, data: { frequencyMhz: 915, spreadingFactor: 7 } },
      { id: "sd1", type: "spi_device", position: { x: 0, y: 0 }, data: { sdFileName: "/log.txt" } },
      { id: "lat1", type: "latch", position: { x: 0, y: 0 }, data: { initialState: false } },
      { id: "ps1", type: "proc_stats", position: { x: 0, y: 0 }, data: { intervalMs: 2000 } },
    ],
    edges: [
      { id: "e1", source: "in1", target: "deb1" },
      { id: "e2", source: "deb1", target: "out1" },
      { id: "e3", source: "tmr1", target: "adc1" },
      { id: "e4", source: "adc1", sourceHandle: "voltage", target: "flt1" },
      { id: "e5", source: "flt1", target: "map1" },
      { id: "e6", source: "map1", target: "pwm1" },
    ],
  };
}

describe("Generic Arduino targets (rp2040, stm32f401)", () => {
  it("resolves rp2040 and stm32f401 explicitly without falling back to esp32", () => {
    for (const tid of GENERIC_TARGETS) {
      expect(resolveCodegenTarget(tid)).toBe(tid);
      const profile = getTargetProfile(tid);
      expect(profile.id).toBe(tid);
      expect(profile.runtimeEngine).toBe("generic_arduino");
      expect(profile.hasRtos).toBe(false);
      expect(profile.hasBle).toBe(false);
      expect(profile.hasInternalTempSensor).toBe(false);
    }
    expect(TARGET_PROFILES.rp2040.unsupportedNodeTypes).toContain("wifi");
    expect(TARGET_PROFILES.stm32f401.unsupportedNodeTypes).toContain("mqtt_pub");
  });

  it("emits clean non-ESP32 C++ for supported blocks on rp2040 and stm32f401", () => {
    for (const tid of GENERIC_TARGETS) {
      const code = generateFirmware(buildSupportedGenericGraph(tid)).files.map((f) => f.content).join("\n");
      expect(code).not.toContain("#error");
      expect(code).toContain("analogReadResolution(12);");
      expect(code).toContain("Wire.setSDA(");
      expect(code).toContain("Wire.begin();");
      expect(code).toContain("SPI.begin();");
      expect(code).toContain("Serial1.begin(");
      expect(code).toContain("#if defined(HAVE_HWSERIAL1) || defined(ARDUINO_ARCH_RP2040)");
      expect(code).toContain("analogWriteResolution(");
      expect(code).not.toContain("f.printf(");
      expect(code).toContain("f.println(payload);");
      for (const line of code.split("\n")) {
        const match = line.match(/^\s*#(?:endif|else)\b(.*)$/);
        if (match) {
          const trailing = match[1].replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "").trim();
          expect(trailing, `${tid} has trailing tokens after directive: ${line}`).toBe("");
        }
      }
      for (const forbidden of ESP_ONLY_TOKENS) {
        expect(code, `${tid} emitted ESP-only token: ${forbidden}`).not.toContain(forbidden);
      }
    }
  });

  it("generates clean RP2040 code for the vibration_alarm_latch template", () => {
    const tpl = CURATED_TEMPLATES.find((t) => t.id === "vibration_alarm_latch");
    expect(tpl).toBeDefined();
    const code = generateFirmware(tpl!.graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("Target: Raspberry Pi Pico (RP2040) (rp2040)");
    expect(code).not.toContain("#error");
    expect(code).toContain("analogReadResolution(12);");
    for (const forbidden of ESP_ONLY_TOKENS) {
      expect(code).not.toContain(forbidden);
    }
  });

  it("rotates stm32f401 SD logs via SD.remove without SD.rename", () => {
    const code = generateFirmware({
      targetId: "stm32f401",
      nodes: [{ id: "sd1", type: "spi_device", position: { x: 0, y: 0 }, data: { sdFileName: "/log.txt" } }],
      edges: [],
    }).files.map((f) => f.content).join("\n");
    expect(code).toContain('SD.remove("/log.txt");');
    expect(code).not.toContain("SD.rename(");
    expect(code).not.toContain("/log.txt.old");

    const rp2040Code = generateFirmware({
      targetId: "rp2040",
      nodes: [{ id: "sd1", type: "spi_device", position: { x: 0, y: 0 }, data: { sdFileName: "/log.txt" } }],
      edges: [],
    }).files.map((f) => f.content).join("\n");
    expect(rp2040Code).toContain('SD.rename("/log.txt", "/log.txt.old");');
  });

  it("emits #error guards for ESP-only blocks on rp2040 and stm32f401", () => {
    const espOnlyTypes = ["wifi", "mqtt_pub", "mqtt_tls", "web_server", "esp_now", "ota_update", "modbus_tcp", "ble_notify", "rtos_task", "deep_sleep"];
    for (const tid of GENERIC_TARGETS) {
      for (const nodeType of espOnlyTypes) {
        const code = generateFirmware({
          targetId: tid,
          nodes: [{ id: "x1", type: nodeType, position: { x: 0, y: 0 }, data: {} }],
          edges: [],
        }).files.map((f) => f.content).join("\n");
        expect(code, `${tid} should block ${nodeType}`).toContain(`#error "Node type '${nodeType}' is not supported`);
      }
    }
  });
});
