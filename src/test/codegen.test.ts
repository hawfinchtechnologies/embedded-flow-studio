import { describe, it, expect } from "vitest";
import { generateEsp32Firmware } from "../services/codegen";
import {
  INITIAL_NODES,
  INITIAL_EDGES,
  getMqttTelemetryPreset,
  getEndToEndPipelinePreset,
  getJsonParserPipelinePreset,
  getSensorTelemetryPipelinePreset,
  getSmartSensorOledHubPreset,
  getIndustrialGatewayPreset,
} from "../store/flowDefaults";
import { toFlowGraph } from "../store/flowStoreActions";
import { CURATED_TEMPLATES } from "../components/templates/templateData";
import type { FlowGraph } from "../types/graph";

function presetToGraph(preset: { nodes: typeof INITIAL_NODES; edges: typeof INITIAL_EDGES }): FlowGraph {
  return toFlowGraph(preset.nodes, preset.edges, "esp32");
}

describe("Firmware Codegen — Reported Flows & Hardware Drivers", () => {
  it("generates real digitalRead, debounce, digitalWrite, and state-change MQTT publish for Flicker-Free Warning Light & Alert", () => {
    const graph = toFlowGraph(INITIAL_NODES, INITIAL_EDGES, "esp32");
    const obf = generateEsp32Firmware(graph, { obfuscateSecrets: true });
    const plain = generateEsp32Firmware(graph, { obfuscateSecrets: false });

    for (const res of [obf, plain]) {
      expect(res.files.map((f) => f.content).join("\n")).toContain("#include <Arduino.h>");
      expect(res.files.map((f) => f.content).join("\n")).toContain("digitalRead(PIN_NODE_DI_1)");
      expect(res.files.map((f) => f.content).join("\n")).toContain("updateDebounce_node_deb_1(");
      expect(res.files.map((f) => f.content).join("\n")).toContain("digitalWrite(PIN_NODE_DO_1, debVal_node_deb_1 ? HIGH : LOW)");
      expect(res.files.map((f) => f.content).join("\n")).toContain("mqttPending_node_deb_1_node_mqtt_1");
      expect(res.files.map((f) => f.content).join("\n")).toContain('\\"pin\\":%d,\\"state\\":%s,\\"value\\":%d');
      expect(res.files.map((f) => f.content).join("\n")).toContain("publishMqtt_node_mqtt_1(diPayload)");
      // Must NOT fall back to fake ESP32 CPU stats telemetry
      expect(res.files.map((f) => f.content).join("\n")).not.toContain("temperatureRead()");
      expect(res.files.map((f) => f.content).join("\n")).not.toContain("[TELEMETRY] Broadcast");
    }

    // Persistent broker host string (no dangling temporary c_str) & non-VLA deobfuscator
    expect(obf.files.map((f) => f.content).join("\n")).toContain("String mqttBrokerHost;");
    expect(obf.files.map((f) => f.content).join("\n")).toContain("mqttBrokerHost = deobfuscateSecret(OBF_MQTT_BROKER");
    expect(obf.files.map((f) => f.content).join("\n")).toContain("mqttClient.setServer(mqttBrokerHost.c_str(), MQTT_PORT)");
    expect(obf.files.map((f) => f.content).join("\n")).not.toContain("char buf[len + 1];");
  });

  it("generates full ADC -> EMA -> threshold -> solenoid relay digitalWrite + MQTT for Smart Irrigation System", () => {
    const tpl = CURATED_TEMPLATES.find((t) => t.id === "smart_irrigation")!;
    const res = generateEsp32Firmware(tpl.graph, { obfuscateSecrets: true });

    expect(res.files.map((f) => f.content).join("\n")).toContain("timerFired_tmr_1");
    expect(res.files.map((f) => f.content).join("\n")).toContain("readAdcVoltage_adc_1()");
    expect(res.files.map((f) => f.content).join("\n")).toContain("updateFilter_flt_1(");
    expect(res.files.map((f) => f.content).join("\n")).toContain("bool cond_thr_1 = ((fltVal_flt_1) < 1.80f);");
    expect(res.files.map((f) => f.content).join("\n")).toContain("digitalWrite(PIN_REL_1, gpioOutVal ? HIGH : LOW);");
    expect(res.files.map((f) => f.content).join("\n")).toContain("publishMqtt_mqt_1(");
    expect(res.files.map((f) => f.content).join("\n")).not.toContain("LEDC_CHAN_");
  });

  it("wires Sample Clock -> real BMP280 driver -> OLED line_1 & progress + BLE notify for Room Climate Monitor", () => {
    const graph = presetToGraph(getSmartSensorOledHubPreset());
    const res = generateEsp32Firmware(graph, { obfuscateSecrets: true });

    expect(res.files.map((f) => f.content).join("\n")).toContain("#include <Adafruit_BMP280.h>");
    expect(res.files.map((f) => f.content).join("\n")).toContain("Adafruit_BMP280 bmp_node_i2c_sensor_1;");
    expect(res.files.map((f) => f.content).join("\n")).toContain("bmp_node_i2c_sensor_1.begin(0x76)");
    expect(res.files.map((f) => f.content).join("\n")).toContain("bmp_node_i2c_sensor_1.readTemperature()");
    expect(res.files.map((f) => f.content).join("\n")).toContain("bmp_node_i2c_sensor_1.readPressure()");
    // Timer triggers sensor directly; no autonomous poll variable or fake counter
    expect(res.files.map((f) => f.content).join("\n")).toContain("if (timerFired_node_timer_proto)");
    expect(res.files.map((f) => f.content).join("\n")).toContain("if (pollI2cSensor_node_i2c_sensor_1())");
    expect(res.files.map((f) => f.content).join("\n")).not.toContain("lastI2cPoll_node_i2c_sensor_1");
    expect(res.files.map((f) => f.content).join("\n")).not.toContain("sampleCounter");
    // Preserved handles: line_1 + progress + BLE json notify + deferred OLED flush
    expect(res.files.map((f) => f.content).join("\n")).toContain("setOledLine1_node_oled_1(");
    expect(res.files.map((f) => f.content).join("\n")).toContain("setOledProgress_node_oled_1(");
    expect(res.files.map((f) => f.content).join("\n")).toContain("notifyBle_node_ble_1(i2cJson_node_i2c_sensor_1);");
    expect(res.files.map((f) => f.content).join("\n")).toContain("flushOled_node_oled_1(now);");
    expect(res.files.map((f) => f.content).join("\n")).toContain("auto rxVal = pChar->getValue();");
    expect(res.files.map((f) => f.content).join("\n")).toContain("bleLastPayload_node_ble_1");
    // No duplicate unscoped oledBuf_node_i2c_sensor_1 declarations
    expect(res.files.map((f) => f.content).join("\n")).not.toContain("char oledBuf_node_i2c_sensor_1[32]");
  });

  it("emits real hardware drivers for all 7 I2C sensor models plus generic Wire fallback", () => {
    const cases: Array<{ model: string; addr: number; expected: string[] }> = [
      { model: "bmp280", addr: 0x76, expected: ["#include <Adafruit_BMP280.h>", ".begin(0x76)", "readTemperature()"] },
      { model: "bmp388", addr: 0x77, expected: ["#include <Adafruit_BMP3XX.h>", "begin_I2C(0x77, &Wire)", "performReading()"] },
      { model: "sht31", addr: 0x44, expected: ["#include <Adafruit_SHT31.h>", ".begin(0x44)", "readHumidity()"] },
      { model: "dht22", addr: 0x5c, expected: ["Wire.beginTransmission((uint8_t)0x5C)", "Wire.write((uint8_t)0x03)", "Wire.requestFrom((uint8_t)0x5C, (uint8_t)8)"] },
      { model: "mpu6050", addr: 0x68, expected: ["#include <Adafruit_MPU6050.h>", "#include <Adafruit_Sensor.h>", ".begin(0x68, &Wire)", "getEvent("] },
      { model: "ina219", addr: 0x40, expected: ["#include <Adafruit_INA219.h>", "ina219_s1(0x40)", "getBusVoltage_V()", "getCurrent_mA()"] },
      { model: "vl53l0x", addr: 0x29, expected: ["#include <Adafruit_VL53L0X.h>", ".begin(0x29, false, &Wire)", "rangingTest("] },
      { model: "custom_raw", addr: 0x48, expected: ["Wire.requestFrom((uint8_t)0x48, (uint8_t)2)"] },
    ];

    for (const c of cases) {
      const graph: FlowGraph = {
        targetId: "esp32",
        nodes: [{ id: "s1", type: "i2c_sensor", data: { sensorType: c.model, i2cAddr: c.addr, outputKey: "temperature" } }],
        edges: [],
      };
      const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
      expect(code).not.toContain("sampleCounter");
      for (const snippet of c.expected) {
        expect(code).toContain(snippet);
      }
    }
  });

  it("supports Modbus FC04, Core 2.x/3.x LEDC PWM, logic gates, latches, and all presets/templates cleanly", () => {
    const energy = CURATED_TEMPLATES.find((t) => t.id === "industrial_energy")!;
    const energyCode = generateEsp32Firmware(energy.graph).files.map((f) => f.content).join("\n");
    expect(energyCode).toContain("readInputRegisters(30001, 2)");
    expect(energyCode).toContain("if (pollModbus_mod_2())");
    expect(energyCode).not.toContain("lastModbusPoll_mod_2");
    expect(energyCode).toContain("setOledLine1_oled_2(");
    expect(energyCode).toContain("publishMqtt_mqt_2(");

    const indGateway = presetToGraph(getIndustrialGatewayPreset());
    const indCode = generateEsp32Firmware(indGateway).files.map((f) => f.content).join("\n");
    expect(indCode).toContain("formatString_node_fmt_1(");
    expect(indCode).toContain("sendLoRaPacket_node_lora_1(fmtPayload_node_fmt_1)");
    expect(indCode).not.toContain("formatSlot0_");
    expect(indCode).not.toContain("formattedStr_");

    const jsonPreset = presetToGraph(getJsonParserPipelinePreset());
    const jsonCode = generateEsp32Firmware(jsonPreset).files.map((f) => f.content).join("\n");
    expect(jsonCode).toContain("ESP_ARDUINO_VERSION_MAJOR >= 3");
    expect(jsonCode).toContain("writePwm_node_pwm_1(");

    const allFlows: FlowGraph[] = [
      toFlowGraph(INITIAL_NODES, INITIAL_EDGES, "esp32"),
      presetToGraph(getMqttTelemetryPreset()),
      presetToGraph(getEndToEndPipelinePreset()),
      jsonPreset,
      presetToGraph(getSensorTelemetryPipelinePreset()),
      presetToGraph(getSmartSensorOledHubPreset()),
      indGateway,
      ...CURATED_TEMPLATES.map((t) => t.graph),
    ];

    for (const flow of allFlows) {
      const code = generateEsp32Firmware(flow, { obfuscateSecrets: true }).files.map((f) => f.content).join("\n");
      expect(code).toContain("void setup()");
      expect(code).toContain("void loop()");
      expect(code).not.toContain("sampleCounter");
      expect(code).not.toContain("LEDC_CHAN_");
      expect(code).not.toContain("formatSlot0_");
      expect(code).not.toContain("formattedStr_");
    }
  });

  it("handles cyclic graphs without infinite recursion and routes chained logic gates", () => {
    const cyclicGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "di_a", type: "gpio_in", data: { pin: 4, pull: "up" } },
        { id: "di_b", type: "gpio_in", data: { pin: 5, pull: "up" } },
        { id: "gate_1", type: "logic_gate", data: { gateType: "AND", inputCount: 2 } },
        { id: "do_out", type: "gpio_out", data: { pin: 2 } },
        { id: "adc_c", type: "adc_in", data: { adcPin: 34 } },
        { id: "flt_a", type: "signal_filter", data: { filterType: "ema", alpha: 0.2 } },
        { id: "flt_b", type: "signal_filter", data: { filterType: "ema", alpha: 0.2 } },
      ],
      edges: [
        { id: "g1", source: "di_a", target: "gate_1", targetHandle: "in_0" },
        { id: "g2", source: "di_b", target: "gate_1", targetHandle: "in_1" },
        { id: "g3", source: "gate_1", target: "do_out" },
        { id: "c1", source: "adc_c", target: "flt_a" },
        { id: "c2", source: "flt_a", target: "flt_b" },
        { id: "c3", source: "flt_b", target: "flt_a" },
      ],
    };

    const code = generateEsp32Firmware(cyclicGraph).files.map((f) => f.content).join("\n");
    expect(code).toContain("evalGate_gate_1(gpioState_di_a, gpioState_di_b)");
    expect(code).toContain("digitalWrite(PIN_DO_OUT, gpioOutVal ? HIGH : LOW)");
    expect(code).toContain("updateFilter_flt_a(");
    expect(code).toContain("updateFilter_flt_b(");
  });

  it("omits null check on fixed char arrays from string_format when converted to bool", () => {
    const graph: FlowGraph = {
      targetId: "esp32c3",
      nodes: [
        { id: "adc_1", type: "adc_in", data: { adcPin: 0 } },
        { id: "fmt_1", type: "string_format", data: { template: "v={0}", inputCount: 1 } },
        { id: "do_1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "adc_1", target: "fmt_1", targetHandle: "slot_0" },
        { id: "e2", source: "fmt_1", target: "do_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("char fmtPayload_fmt_1[256];");
    expect(code).not.toContain("(fmtPayload_fmt_1) != nullptr");
    expect(code).toContain("(fmtPayload_fmt_1)[0] != '\\0'");
  });
});
