import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act, waitFor } from "@testing-library/react";
import { App } from "../App";
import { Sidebar } from "../components/layout/Sidebar";
import { TitleBar } from "../components/layout/TitleBar";
import { ToastHost } from "../components/ui/ToastHost";
import { DialogHost } from "../components/ui/DialogHost";
import { useFlowStore } from "../store/useFlowStore";
import { useDeviceStore } from "../store/useDeviceStore";
import { useDialogStore } from "../store/useDialogStore";
import { detectDeviceTargetMismatch, TARGET_NOT_SELECTED_ERROR } from "../store/flashValidation";
import { TauriApi } from "../services/tauri";
import { generateFirmware } from "../services/codegen";
import { executeSimulationTick } from "../components/simulation/nodeSimulators";
import type { DiscoveredDevice, TargetDefinition } from "../types/device";
import type { FlashProgress, FlowGraph } from "../types/graph";

const ESP_TARGETS = ["esp32", "esp32s3", "esp32c3", "esp32c6", "esp8266"] as const;

const SAMPLE_TARGETS: TargetDefinition[] = [
  {
    id: "esp32", name: "ESP32-WROOM-32", family: "ESP32", vendor: "Espressif",
    architecture: "Xtensa LX6", defaultBaudRate: 115200,
    supportedFlashModes: ["dio"], supportedFlashFrequencies: ["40m"],
    pins: [{ number: 4, name: "GPIO4", capabilities: ["GPIO"], isInputOnly: false, isStrappingPin: false }],
    supportedCapabilities: ["gpio", "wifi", "mqtt"],
  },
  {
    id: "esp32s3", name: "ESP32-S3-DevKitC-1", family: "ESP32", vendor: "Espressif",
    architecture: "Xtensa LX7", defaultBaudRate: 115200,
    supportedFlashModes: ["dio"], supportedFlashFrequencies: ["80m"],
    pins: [{ number: 4, name: "GPIO4", capabilities: ["GPIO"], isInputOnly: false, isStrappingPin: false }],
    supportedCapabilities: ["gpio", "wifi", "mqtt"],
  },
];

const SAMPLE_USB_DEVICE: DiscoveredDevice = {
  portName: "ttyUSB0", path: "/dev/ttyUSB0", isUsb: true,
  vid: "10c4", pid: "ea60", detectedChip: "ESP32 (CP2102)",
};

function resetAllStores() {
  for (const t of useDialogStore.getState().toasts) useDialogStore.getState().dismissToast(t.id);
  useDialogStore.setState({ dialog: null, toasts: [] });
  useDeviceStore.setState({ devices: [], selectedDevice: null, isScanning: false });
  useFlowStore.setState({
    nodes: [], edges: [], selectedTargetId: "", targetHighlightNonce: 0,
    targets: SAMPLE_TARGETS, capabilities: [], validationReport: null,
    flashProgress: null, isFlashing: false, isLocked: false,
  });
}

describe("Issue #14 — Defect A: Mandatory Target Silicon Selection & Flash Errors", () => {
  let alertSpy: ReturnType<typeof vi.spyOn>;
  let confirmSpy: ReturnType<typeof vi.spyOn>;
  let promptSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAllStores();
    alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    confirmSpy = vi.spyOn(window, "confirm").mockImplementation(() => true);
    promptSpy = vi.spyOn(window, "prompt").mockImplementation(() => "x");
  });

  afterEach(() => {
    cleanup();
    resetAllStores();
  });

  it("initializes unselected, does not auto-pick esp32 in initTargets, and resets in createNewFlow", async () => {
    vi.spyOn(TauriApi, "listTargets").mockResolvedValue(SAMPLE_TARGETS);
    vi.spyOn(TauriApi, "listCapabilities").mockResolvedValue([]);
    useFlowStore.setState({ targets: [], selectedTargetId: "" });

    await useFlowStore.getState().initTargets();
    expect(useFlowStore.getState().selectedTargetId).toBe("");
    expect(useFlowStore.getState().targets).toHaveLength(2);

    useFlowStore.setState({ selectedTargetId: "esp32s3" });
    useFlowStore.getState().createNewFlow();
    expect(useFlowStore.getState().selectedTargetId).toBe("");
  });

  it("blocks Flash click when Target Silicon is unselected, shows custom toast, and focuses dropdown", async () => {
    const flashSpy = vi.spyOn(TauriApi, "flashFlow").mockResolvedValue();
    useDeviceStore.setState({ devices: [SAMPLE_USB_DEVICE], selectedDevice: SAMPLE_USB_DEVICE });

    render(
      <>
        <TitleBar onOpenSettings={() => {}} onOpenDiagnostics={() => {}} onOpenCode={() => {}} />
        <Sidebar />
        <DialogHost />
        <ToastHost />
      </>
    );

    const flashBtn = screen.getByRole("button", { name: "Flash Hardware" });
    expect(flashBtn).not.toBeDisabled();
    expect(flashBtn).toHaveAttribute("title", "Select Target Silicon before flashing");

    await act(async () => {
      fireEvent.click(flashBtn);
    });

    expect(flashSpy).not.toHaveBeenCalled();
    expect(await screen.findByText(TARGET_NOT_SELECTED_ERROR)).toBeInTheDocument();
    expect(document.activeElement?.id).toBe("target-silicon-select");
    expect(alertSpy).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(promptSpy).not.toHaveBeenCalled();
  });

  it("rejects programmatic startFlashing for empty or injected targets and sends strict camelCase on valid target", async () => {
    const flashSpy = vi.spyOn(TauriApi, "flashFlow").mockResolvedValue();
    vi.spyOn(TauriApi, "validateFlow").mockResolvedValue({ isValid: true, errorCount: 0, warningCount: 0, diagnostics: [] });

    await expect(useFlowStore.getState().startFlashing("/dev/ttyUSB0", 115200, false)).rejects.toThrow(/Target Silicon not selected/i);
    useFlowStore.setState({ selectedTargetId: "bad_board; rm -rf /" });
    await expect(useFlowStore.getState().startFlashing("/dev/ttyUSB0", 115200, false)).rejects.toThrow(/not a valid board profile/i);
    expect(flashSpy).not.toHaveBeenCalled();

    useFlowStore.setState({ selectedTargetId: "esp32s3" });
    await useFlowStore.getState().startFlashing("/dev/ttyUSB0", 460800, true);
    expect(flashSpy).toHaveBeenCalledTimes(1);
    const arg = flashSpy.mock.calls[0][0];
    expect(Object.keys(arg).sort()).toEqual(["baudRate", "eraseAll", "files", "portPath", "sourceCode", "targetId"]);
    expect(arg).toMatchObject({ portPath: "/dev/ttyUSB0", targetId: "esp32s3", baudRate: 460800, eraseAll: true });
    expect(Array.isArray(arg.files) && arg.files.length >= 1).toBe(true);
  });

  it("surfaces backend flash-progress error and completion events as visible toasts in App", async () => {
    let listener: ((p: FlashProgress) => void) | undefined;
    vi.spyOn(TauriApi, "onFlashProgress").mockImplementation(async (cb) => {
      listener = cb;
      return () => {};
    });

    render(<App />);
    await waitFor(() => expect(listener).toBeDefined());

    act(() => {
      listener?.({ percentage: 0, step: "VALIDATION_ERROR", detail: "No Target Silicon selected.", isComplete: true, error: "No Target Silicon selected." });
    });
    expect(await screen.findByText("No Target Silicon selected.")).toBeInTheDocument();
    expect(useFlowStore.getState().isFlashing).toBe(false);

    act(() => {
      listener?.({ percentage: 100, step: "COMPLETE", detail: "Firmware flashed cleanly.", isComplete: true });
    });
    expect(await screen.findByText("Firmware flashed cleanly.")).toBeInTheDocument();
  });

  it("detects unambiguous VID/PID mismatches while ignoring shared USB-UART bridges", () => {
    const rp2040Dev: DiscoveredDevice = { ...SAMPLE_USB_DEVICE, vid: "2e8a", pid: "000a", detectedChip: "RP2040" };
    const stlinkDev: DiscoveredDevice = { ...SAMPLE_USB_DEVICE, vid: "0483", pid: "3748", detectedChip: "ST-LINK" };
    const espNativeDev: DiscoveredDevice = { ...SAMPLE_USB_DEVICE, vid: "303a", pid: "1001", detectedChip: "ESP32-S3/C3/C6" };
    const ch340Dev: DiscoveredDevice = { ...SAMPLE_USB_DEVICE, vid: "1a86", pid: "7523", detectedChip: "CH340" };

    expect(detectDeviceTargetMismatch(rp2040Dev, "esp32")).toContain("RP2040");
    expect(detectDeviceTargetMismatch(rp2040Dev, "rp2040")).toBeNull();
    expect(detectDeviceTargetMismatch(stlinkDev, "esp32")).toContain("ST-LINK");
    expect(detectDeviceTargetMismatch(stlinkDev, "stm32f401")).toBeNull();
    expect(detectDeviceTargetMismatch(espNativeDev, "esp8266")).toContain("Native USB");
    expect(detectDeviceTargetMismatch(espNativeDev, "esp32s3")).toBeNull();
    expect(detectDeviceTargetMismatch(SAMPLE_USB_DEVICE, "esp8266")).toBeNull();
    expect(detectDeviceTargetMismatch(ch340Dev, "esp32")).toBeNull();
  });
});

describe("Issue #14 — Defect B: Combined Multi-GPIO MQTT Publish", () => {
  it("generates a single combined JSON batch publish for 2-3 GPIO inputs across all 5 ESP targets", () => {
    for (const targetId of ESP_TARGETS) {
      const graph: FlowGraph = {
        targetId,
        nodes: [
          { id: "w1", type: "wifi", data: { ssid: "Net", password: "Pass" } },
          { id: "di1", type: "gpio_in", data: { label: "Door 1", pin: 4, pull: "up" } },
          { id: "di2", type: "gpio_in", data: { label: "Door 2", pin: 5, pull: "up" } },
          { id: "di3", type: "gpio_in", data: { label: "Button 3", pin: 12, pull: "up" } },
          { id: "pub1", type: "mqtt_pub", data: { broker: "broker.emqx.io", port: 1883, topic: "line/inputs" } },
        ],
        edges: [
          { id: "e1", source: "di1", target: "pub1" },
          { id: "e2", source: "di2", target: "pub1" },
          { id: "e3", source: "di3", target: "pub1" },
        ],
      };
      const code = generateFirmware(graph, { obfuscateSecrets: true }).files.map((f) => f.content).join("\n");
      expect(code).toContain("bool mqttBatchPending_pub1 = false;");
      expect(code).toContain("static void appendGpioStatusJson(");
      expect(code).toContain("if (mqttBatchPending_pub1 && mqttClient.connected())");
      expect(code).toContain("if (publishMqtt_pub1(diBatchPayload_pub1))");
      expect(code).not.toContain("mqttPending_di1_pub1");
      expect(code).not.toContain("mqttPending_di2_pub1");
      expect(code.indexOf("digitalRead(PIN_DI3)")).toBeLessThan(code.indexOf("if (mqttBatchPending_pub1 && mqttClient.connected())"));
    }
  });

  it("combines direct + debounced GPIO inputs for mqtt_pub and mqtt_tls, and keeps 1-input backward compatibility", () => {
    const mixed: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "Net", password: "Pass" } },
        { id: "di1", type: "gpio_in", data: { label: "Direct", pin: 4, pull: "up" } },
        { id: "di2", type: "gpio_in", data: { label: "Debounced", pin: 5, pull: "up" } },
        { id: "deb2", type: "debounce", data: { debounceMs: 50 } },
        { id: "pub1", type: "mqtt_pub", data: { broker: "broker.emqx.io", port: 1883 } },
        { id: "tls1", type: "mqtt_tls", data: { broker: "iot.example.com", tlsPort: 8883 } },
      ],
      edges: [
        { id: "e1", source: "di1", target: "pub1" },
        { id: "e2", source: "di2", target: "deb2" },
        { id: "e3", source: "deb2", target: "pub1" },
        { id: "e4", source: "di1", target: "tls1" },
        { id: "e5", source: "deb2", target: "tls1" },
      ],
    };
    const mixedCode = generateFirmware(mixed).files.map((f) => f.content).join("\n");
    expect(mixedCode).toContain('appendGpioStatusJson(diBatchPayload_pub1, sizeof(diBatchPayload_pub1), &pos, true, PIN_DI1, "Direct", gpioState_di1)');
    expect(mixedCode).toContain('appendGpioStatusJson(diBatchPayload_pub1, sizeof(diBatchPayload_pub1), &pos, false, PIN_DI2, "Debounced", debStable_deb2)');
    expect(mixedCode).toContain("publishMqttTls_tls1(diBatchPayload_tls1);");

    const single: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "di1", type: "gpio_in", data: { pin: 4, pull: "up" } },
        { id: "pub1", type: "mqtt_pub", data: { broker: "broker.emqx.io", port: 1883 } },
      ],
      edges: [{ id: "e1", source: "di1", target: "pub1" }],
    };
    const singleCode = generateFirmware(single).files.map((f) => f.content).join("\n");
    expect(singleCode).toContain("mqttPending_di1_pub1");
    expect(singleCode).toContain('\\"pin\\":%d,\\"state\\":%s,\\"value\\":%d');
    expect(singleCode).not.toContain("mqttBatchPending_pub1");
  });

  it("safely escapes adversarial GPIO labels and simulates combined JSON snapshots", () => {
    const advGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "di1", type: "gpio_in", data: { label: 'Door "1" %s%n\n\\', pin: 4 } },
        { id: "di2", type: "gpio_in", data: { label: "Sensor 2", pin: 5 } },
        { id: "pub1", type: "mqtt_pub", data: {} },
      ],
      edges: [
        { id: "e1", source: "di1", target: "pub1" },
        { id: "e2", source: "di2", target: "pub1" },
      ],
    };
    const code = generateFirmware(advGraph).files.map((f) => f.content).join("\n");
    const callLine = code.split("\n").find((l) => l.includes("appendGpioStatusJson(diBatchPayload_pub1") && l.includes("PIN_DI1")) ?? "";
    expect(callLine).toContain('Door \\\\\\"1\\\\\\" %s%n\\\\\\\\');
    expect(callLine).toContain("\\\\\\\\");
    expect(callLine).not.toContain("\n");
    expect(code).toContain('\\"label\\":\\"%s\\"');

    const sim = executeSimulationTick({
      nodes: [
        { id: "di1", type: "gpio_in", data: { label: "Door A", pin: 4 } },
        { id: "di2", type: "gpio_in", data: { label: "Door B", pin: 5 } },
        { id: "deb2", type: "debounce", data: { debounceMs: 50 } },
        { id: "pub1", type: "mqtt_pub", data: {} },
      ],
      edges: [
        { id: "e1", source: "di1", target: "pub1" },
        { id: "e2", source: "di2", target: "deb2" },
        { id: "e3", source: "deb2", target: "pub1" },
      ],
      mockInputs: { di1: { state: true }, di2: { state: false } },
      prevNodeValues: {},
      tickCount: 1,
      targetId: "esp32",
    });
    const parsed = JSON.parse(String(sim.nodeValues.pub1.payload));
    expect(parsed.inputs).toEqual([
      { pin: 4, label: "Door A", state: true, value: 1 },
      { pin: 5, label: "Door B", state: false, value: 0 },
    ]);
  });
});

describe("Issue #14 — Defect C: Safe Multi-GPIO Output Fan-Out from MQTT Subscriber", () => {
  it("declares mqttState once per subscriber across 2-3 GPIO outputs on all 5 ESP targets", () => {
    for (const targetId of ESP_TARGETS) {
      const graph: FlowGraph = {
        targetId,
        nodes: [
          { id: "w1", type: "wifi", data: { ssid: "Net", password: "Pass" } },
          { id: "sub1", type: "mqtt_sub", data: { topic: "plant/relays" } },
          { id: "do1", type: "gpio_out", data: { pin: 2 } },
          { id: "do2", type: "gpio_out", data: { pin: 13 } },
          { id: "do3", type: "gpio_out", data: { pin: 15 } },
          { id: "pwm1", type: "pwm_out", data: { pin: 14, frequency: 1000, resolution: 8 } },
          { id: "je1", type: "json_extract", data: { jsonKey: "cmd" } },
        ],
        edges: [
          { id: "e1", source: "sub1", target: "do1" },
          { id: "e2", source: "sub1", target: "do2" },
          { id: "e3", source: "sub1", target: "do3" },
          { id: "e4", source: "sub1", target: "pwm1" },
          { id: "e5", source: "sub1", target: "je1" },
        ],
      };
      const code = generateFirmware(graph).files.map((f) => f.content).join("\n");
      expect(code.match(/const bool mqttState_sub1 =/g)).toHaveLength(1);
      expect(code).not.toContain("bool state =");
      expect(code).toContain("digitalWrite(PIN_DO1, mqttState_sub1 ? HIGH : LOW);");
      expect(code).toContain("digitalWrite(PIN_DO2, mqttState_sub1 ? HIGH : LOW);");
      expect(code).toContain("digitalWrite(PIN_DO3, mqttState_sub1 ? HIGH : LOW);");
      expect(code).toContain("    {\n      float val_pwm1 = atof(msgBuf);");
      expect(code).toContain("    {\n      StaticJsonDocument<256> doc_je1;");
    }
  });

  it("preserves single mqtt_sub -> gpio_out and accurately simulates boolean fan-out payloads", () => {
    const single: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "sub1", type: "mqtt_sub", data: { topic: "relay/1" } },
        { id: "do1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [{ id: "e1", source: "sub1", target: "do1" }],
    };
    const code = generateFirmware(single).files.map((f) => f.content).join("\n");
    expect(code.match(/const bool mqttState_sub1 =/g)).toHaveLength(1);
    expect(code).toContain("digitalWrite(PIN_DO1, mqttState_sub1 ? HIGH : LOW);");

    const simNodes = [
      { id: "sub1", type: "mqtt_sub", data: {} },
      { id: "do1", type: "gpio_out", data: { pin: 2 } },
      { id: "do2", type: "gpio_out", data: { pin: 16 } },
    ];
    const simEdges = [
      { id: "e1", source: "sub1", target: "do1" },
      { id: "e2", source: "sub1", target: "do2" },
    ];
    for (const [payload, expected] of [["1", true], ["0", false], ["false", false], ["on", true]] as const) {
      const res = executeSimulationTick({
        nodes: simNodes, edges: simEdges, mockInputs: { sub1: { payload } },
        prevNodeValues: {}, tickCount: 1, targetId: "esp32",
      });
      expect(res.nodeValues.do1.state).toBe(expected);
      expect(res.nodeValues.do2.state).toBe(expected);
    }
  });
});
