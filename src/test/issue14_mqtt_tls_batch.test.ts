import { describe, it, expect, vi, beforeEach } from "vitest";
import { generateFirmware } from "../services/codegen";
import {
  ESP32_BATCH_MAX_BYTES,
  ESP8266_TLS_BATCH_MAX_BYTES,
  MQTT_PACKET_HEADROOM_BYTES,
} from "../services/codegen/gpio_mqtt_batch";
import { executeSimulationTick } from "../components/simulation/nodeSimulators";
import { useFlowStore } from "../store/useFlowStore";
import { useDialogStore } from "../store/useDialogStore";
import { TauriApi } from "../services/tauri";
import type { FlowGraph, FlowNode, FlowEdge } from "../types/graph";

const ESP32_TARGETS = ["esp32", "esp32s3", "esp32c3", "esp32c6"] as const;
const ALL_ESP_TARGETS = [...ESP32_TARGETS, "esp8266"] as const;

function buildMqttTlsMultiGpioGraph(
  targetId: string,
  gpioCount: number,
  withTrigger: boolean
): FlowGraph {
  const nodes: FlowNode[] = [
    { id: "w1", type: "wifi", data: { ssid: "PlantWiFi", password: "PlantPassword" } },
    {
      id: "tls1",
      type: "mqtt_tls",
      data: { broker: "iot.example.com", tlsPort: 8883, topic: "plant/line1/di" },
    },
  ];
  const edges: FlowEdge[] = [];

  for (let i = 1; i <= gpioCount; i++) {
    const id = `di${i}`;
    nodes.push({
      id,
      type: "gpio_in",
      data: { label: `Sensor Channel ${i}`, pin: (i % 12) + 2, pull: "up" },
    });
    edges.push({
      id: `e_${id}_tls`,
      source: id,
      sourceHandle: "out",
      target: "tls1",
      targetHandle: "payload",
    });
  }

  if (withTrigger) {
    nodes.push({ id: "tmr1", type: "interval_timer", data: { intervalMs: 5000 } });
    edges.push({
      id: "e_tmr_trig",
      source: "tmr1",
      sourceHandle: "trigger",
      target: "tls1",
      targetHandle: "trigger",
    });
  }

  return { targetId, nodes, edges };
}

function extractTlsSizes(code: string) {
  const batchMatch = code.match(/char diBatchPayload_tls1\[(\d+)\];/);
  const cacheMatch = code.match(/char mqttTlsLastPayload_tls1\[(\d+)\] = "";/);
  const bufMatch = code.match(/mqttTlsClient_tls1\.setBufferSize\((\d+)\);/);
  return {
    batchSize: batchMatch ? Number(batchMatch[1]) : NaN,
    lastPayloadSize: cacheMatch ? Number(cacheMatch[1]) : NaN,
    clientBufferSize: bufMatch ? Number(bufMatch[1]) : NaN,
  };
}

describe("Issue #14 Round 2 — P1-1: mqtt_tls Buffer Parity & PubSubClient Headroom", () => {
  it("enforces diBatchPayload <= mqttTlsLastPayload and setBufferSize >= diBatchPayload + 128 across 2, 6, 12, 16 inputs on ESP32-family and ESP8266", () => {
    for (const targetId of ALL_ESP_TARGETS) {
      const isEsp8266 = targetId === "esp8266";
      for (const gpioCount of [2, 6, 12, 16]) {
        for (const withTrigger of [true, false]) {
          const code = generateFirmware(
            buildMqttTlsMultiGpioGraph(targetId, gpioCount, withTrigger)
          ).files.map((f) => f.content).join("\n");
          const { batchSize, lastPayloadSize, clientBufferSize } = extractTlsSizes(code);

          expect(batchSize, `${targetId}/${gpioCount}/trig=${withTrigger}`).toBeGreaterThanOrEqual(256);
          expect(lastPayloadSize, `${targetId}/${gpioCount}/trig=${withTrigger}`).toBeGreaterThanOrEqual(batchSize);
          expect(
            clientBufferSize,
            `${targetId}/${gpioCount}/trig=${withTrigger} headroom`
          ).toBeGreaterThanOrEqual(batchSize + MQTT_PACKET_HEADROOM_BYTES);

          if (isEsp8266) {
            expect(batchSize).toBeLessThanOrEqual(ESP8266_TLS_BATCH_MAX_BYTES);
            expect(lastPayloadSize).toBeLessThanOrEqual(ESP8266_TLS_BATCH_MAX_BYTES);
            expect(clientBufferSize).toBe(1024);
          } else {
            expect(batchSize).toBeLessThanOrEqual(ESP32_BATCH_MAX_BYTES);
            expect(lastPayloadSize).toBeLessThanOrEqual(ESP32_BATCH_MAX_BYTES);
            expect(clientBufferSize).toBeLessThanOrEqual(1280);
          }

          if (withTrigger) {
            expect(code).toContain("cacheMqttTlsPayload_tls1(diBatchPayload_tls1);");
            expect(code).not.toContain("publishMqttTls_tls1(diBatchPayload_tls1);");
          } else {
            expect(code).toContain("publishMqttTls_tls1(diBatchPayload_tls1);");
            expect(code).not.toContain("cacheMqttTlsPayload_tls1(diBatchPayload_tls1);");
          }
        }
      }
    }
  });

  it("checks exact expected buffer dimensions for 6 and 12 inputs on ESP32 and ESP8266", () => {
    const esp32_6 = extractTlsSizes(generateFirmware(buildMqttTlsMultiGpioGraph("esp32", 6, true)).files.map((f) => f.content).join("\n"));
    expect(esp32_6).toEqual({ batchSize: 608, lastPayloadSize: 608, clientBufferSize: 1024 });

    const esp32_12 = extractTlsSizes(generateFirmware(buildMqttTlsMultiGpioGraph("esp32", 12, true)).files.map((f) => f.content).join("\n"));
    expect(esp32_12).toEqual({ batchSize: 1024, lastPayloadSize: 1024, clientBufferSize: 1152 });

    const esp8266_6 = extractTlsSizes(generateFirmware(buildMqttTlsMultiGpioGraph("esp8266", 6, true)).files.map((f) => f.content).join("\n"));
    expect(esp8266_6).toEqual({ batchSize: 608, lastPayloadSize: 608, clientBufferSize: 1024 });

    const esp8266_12 = extractTlsSizes(generateFirmware(buildMqttTlsMultiGpioGraph("esp8266", 12, false)).files.map((f) => f.content).join("\n"));
    expect(esp8266_12).toEqual({ batchSize: 896, lastPayloadSize: 896, clientBufferSize: 1024 });
  });

  it("keeps appendGpioStatusJson safe against leading commas and preserves valid ]} termination", () => {
    const code = generateFirmware(buildMqttTlsMultiGpioGraph("esp32", 6, true)).files.map((f) => f.content).join("\n");
    expect(code).toContain("bool needComma = !isFirst && (*pos > 0 && buf[*pos - 1] != '[');");
    expect(code).toContain("if (*pos + (size_t)n > bufSize - 3) return;");
    expect(code).toContain("diBatchPayload_tls1[pos++] = ']';");
    expect(code).toContain("diBatchPayload_tls1[pos++] = '}';");
  });
});

describe("Issue #14 Round 2 — P2-2 & P2-3: Toast Deduplication & Simulator 'out' Handle", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    for (const t of useDialogStore.getState().toasts) useDialogStore.getState().dismissToast(t.id);
    useDialogStore.setState({ dialog: null, toasts: [] });
    useFlowStore.setState({
      nodes: [],
      edges: [],
      selectedTargetId: "esp32",
      targets: [],
      flashProgress: null,
      isFlashing: false,
    });
  });

  it("deduplicates synchronous flash error toast when flashProgress.error already recorded the same message", async () => {
    vi.spyOn(TauriApi, "validateFlow").mockResolvedValue({
      isValid: true, errorCount: 0, warningCount: 0, diagnostics: [],
    });
    const showToastSpy = vi.spyOn(useDialogStore.getState(), "showToast");

    vi.spyOn(TauriApi, "flashFlow").mockImplementation(async () => {
      const msg = "Validation failed: No Target Silicon selected.";
      useFlowStore.setState({
        flashProgress: { percentage: 0, step: "VALIDATION_ERROR", detail: msg, isComplete: true, error: msg },
      });
      throw new Error(msg);
    });

    await expect(useFlowStore.getState().startFlashing("/dev/ttyUSB0", 115200, false)).rejects.toThrow(
      /No Target Silicon selected/
    );
    expect(showToastSpy).not.toHaveBeenCalled();

    vi.spyOn(TauriApi, "flashFlow").mockRejectedValueOnce(new Error("Port disconnected"));
    await expect(useFlowStore.getState().startFlashing("/dev/ttyUSB0", 115200, false)).rejects.toThrow(
      /Port disconnected/
    );
    expect(showToastSpy).toHaveBeenCalledTimes(1);
    expect(showToastSpy).toHaveBeenCalledWith("Flashing failed: Port disconnected", "error", 7000);
  });

  it("propagates gpio_in and debounce values across canvas edges using sourceHandle='out'", () => {
    const sim = executeSimulationTick({
      nodes: [
        { id: "di1", type: "gpio_in", data: { pin: 4 } },
        { id: "di2", type: "gpio_in", data: { pin: 5 } },
        { id: "deb1", type: "debounce", data: { debounceMs: 50 } },
        { id: "gate1", type: "logic_gate", data: { gateType: "AND", inputCount: 2 } },
        { id: "do1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "di1", sourceHandle: "out", target: "deb1", targetHandle: "in" },
        { id: "e2", source: "deb1", sourceHandle: "out", target: "gate1", targetHandle: "in_0" },
        { id: "e3", source: "di2", sourceHandle: "out", target: "gate1", targetHandle: "in_1" },
        { id: "e4", source: "gate1", sourceHandle: "result", target: "do1", targetHandle: "in" },
      ],
      mockInputs: { di1: { state: false }, di2: { state: true } },
      prevNodeValues: {},
      tickCount: 1,
      targetId: "esp32",
    });

    expect(sim.nodeValues.di1.out).toBe(false);
    expect(sim.nodeValues.deb1.out).toBe(false);
    expect(sim.nodeValues.gate1.result).toBe(false);
    expect(sim.nodeValues.do1.state).toBe(false);

    const simHigh = executeSimulationTick({
      nodes: [
        { id: "di1", type: "gpio_in", data: { pin: 4 } },
        { id: "di2", type: "gpio_in", data: { pin: 5 } },
        { id: "deb1", type: "debounce", data: { debounceMs: 50 } },
        { id: "gate1", type: "logic_gate", data: { gateType: "AND", inputCount: 2 } },
        { id: "do1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "di1", sourceHandle: "out", target: "deb1", targetHandle: "in" },
        { id: "e2", source: "deb1", sourceHandle: "out", target: "gate1", targetHandle: "in_0" },
        { id: "e3", source: "di2", sourceHandle: "out", target: "gate1", targetHandle: "in_1" },
        { id: "e4", source: "gate1", sourceHandle: "result", target: "do1", targetHandle: "in" },
      ],
      mockInputs: { di1: { state: true }, di2: { state: true } },
      prevNodeValues: {},
      tickCount: 2,
      targetId: "esp32",
    });

    expect(simHigh.nodeValues.di1.out).toBe(true);
    expect(simHigh.nodeValues.deb1.out).toBe(true);
    expect(simHigh.nodeValues.gate1.result).toBe(true);
    expect(simHigh.nodeValues.do1.state).toBe(true);
  });
});
