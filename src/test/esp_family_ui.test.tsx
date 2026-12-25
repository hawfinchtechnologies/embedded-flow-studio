import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { ReactFlowProvider } from "@xyflow/react";
import { useFlowStore } from "../store/useFlowStore";
import { createDefaultNodeData } from "../store/flowDefaults";
import { TARGET_PROFILES } from "../services/codegen/target_profile";
import { generateFirmware } from "../services/codegen";
import { CodeExportModal } from "../components/codegen/CodeExportModal";
import { PinoutView } from "../components/canvas/PinoutView";
import { TemplateBrowserModal } from "../components/templates/TemplateBrowserModal";
import { DeepSleepNode } from "../components/nodes/DeepSleepNode";
import { RtosTaskNode } from "../components/nodes/RtosTaskNode";
import { ModbusRtuNode } from "../components/nodes/ModbusRtuNode";
import { UartNode } from "../components/nodes/UartNode";
import { AdcInNode } from "../components/nodes/AdcInNode";
import { OtaUpdateNode } from "../components/nodes/OtaUpdateNode";
import type { TargetDefinition } from "../types/device";

function makeTargetDef(id: "esp32s3" | "esp32c3" | "esp32c6"): TargetDefinition {
  const p = TARGET_PROFILES[id];
  const pins = Array.from({ length: 24 }, (_, num) => ({
    number: num,
    name: `GPIO${num}`,
    capabilities: [
      "GPIO",
      ...(p.adc1Pins.includes(num) ? [`ADC1_CH${num}`] : []),
      ...(p.adc2Pins.includes(num) ? [`ADC2_CH${num}`] : []),
    ],
    isInputOnly: false,
    isStrappingPin: p.strappingPins.includes(num),
    warning: p.usbPins.includes(num) ? "Native USB pin" : undefined,
  })).filter((pin) => !p.forbiddenFlashPins.includes(pin.number));

  return {
    id: p.id,
    name: p.displayName,
    family: "ESP32",
    vendor: "Espressif Systems",
    architecture: p.coreCount === 1 ? "RISC-V Single-Core" : "Xtensa Dual-Core",
    defaultBaudRate: 115200,
    supportedFlashModes: ["dio"],
    supportedFlashFrequencies: ["80m"],
    pins,
    supportedCapabilities: ["gpio", "adc", "pwm", "i2c", "spi", "uart_rs232", "wifi", "bluetooth_ble"],
  };
}

const BASE_NODE_PROPS = {
  selected: false,
  type: "custom",
  zIndex: 0,
  isConnectable: true,
  positionAbsoluteX: 0,
  positionAbsoluteY: 0,
  dragging: false,
  draggable: true,
  selectable: true,
  deletable: true,
};

describe("ESP32-Family Target-Aware UI & Defaults", () => {
  const targets = [makeTargetDef("esp32s3"), makeTargetDef("esp32c3"), makeTargetDef("esp32c6")];

  beforeEach(() => {
    useFlowStore.setState({
      selectedTargetId: "esp32",
      targets,
      nodes: [],
      edges: [],
      validationReport: null,
      isLocked: false,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("creates target-safe default node data for esp32, esp32s3, esp32c3, and esp32c6", () => {
    const s3Adc = createDefaultNodeData("adc_in", "esp32s3");
    expect(s3Adc.adcPin).toBe(1);
    expect(createDefaultNodeData("i2c_sensor", "esp32s3")).toMatchObject({ i2cSda: 8, i2cScl: 9 });

    const c3Uart = createDefaultNodeData("uart_node", "esp32c3");
    expect(c3Uart).toMatchObject({ uartPort: 1, rxPin: 6, txPin: 7 });
    expect(createDefaultNodeData("rtos_task", "esp32c3").coreId).toBe(0);
    expect(createDefaultNodeData("lora_p2p", "esp32c3")).toMatchObject({ spiCsPin: 7, resetPin: 3, irqPin: 10 });

    const c6Mb = createDefaultNodeData("modbus_rtu", "esp32c6");
    expect(c6Mb).toMatchObject({ uartPort: 1, rxPin: 22, txPin: 23, dePin: 10 });
    expect(createDefaultNodeData("rtos_task", "esp32c6").coreId).toBe(0);
    expect(createDefaultNodeData("i2c_sensor", "esp32c6")).toMatchObject({ i2cSda: 6, i2cScl: 7 });
  });

  it("renders dynamic board metadata and USB CDC-on-Boot instructions in CodeExportModal", () => {
    const c6Target = makeTargetDef("esp32c6");
    const generated = generateFirmware({ targetId: "esp32c6", nodes: [], edges: [] });
    render(
      <CodeExportModal
        isOpen={true}
        onClose={() => {}}
        generatedCode={generated}
        portPath="/dev/ttyACM0"
        target={c6Target}
        targetId="esp32c6"
      />
    );
    expect(screen.getByText("ESP32-C6-DevKitC-1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Flash & Security Guide/i }));
    expect(screen.getAllByText(/USB CDC On Boot/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/esp32c6\/stats/i)).toBeInTheDocument();
  });

  it("tracks bus and peripheral pin fields in PinoutView", () => {
    useFlowStore.setState({
      selectedTargetId: "esp32c6",
      targets,
      nodes: [
        { id: "n_i2c", type: "i2c_sensor", position: { x: 0, y: 0 }, data: { label: "BMP280", i2cSda: 6, i2cScl: 7 } },
        { id: "n_mb", type: "modbus_rtu", position: { x: 0, y: 0 }, data: { label: "PLC", rxPin: 22, txPin: 23, dePin: 10 } },
        { id: "n_slp", type: "deep_sleep", position: { x: 0, y: 0 }, data: { label: "Sleep", wakePin: 2 } },
      ],
    });
    render(<PinoutView />);
    expect(screen.getByText("ESP32-C6-DevKitC-1 Pinout")).toBeInTheDocument();
    expect(screen.getByText("BMP280 (SDA)")).toBeInTheDocument();
    expect(screen.getByText("BMP280 (SCL)")).toBeInTheDocument();
    expect(screen.getByText("PLC (RX)")).toBeInTheDocument();
    expect(screen.getByText("PLC (TX)")).toBeInTheDocument();
    expect(screen.getByText("PLC (DE)")).toBeInTheDocument();
    expect(screen.getByText("Sleep (WAKE)")).toBeInTheDocument();
  });

  it("filters curated templates by esp32s3, esp32c3, and esp32c6 in TemplateBrowserModal", () => {
    render(<TemplateBrowserModal isOpen={true} onClose={() => {}} />);
    const select = screen.getByLabelText("Filter templates by target");

    fireEvent.change(select, { target: { value: "esp32s3" } });
    expect(screen.getByText("ESP32-S3 Edge BLE + I2C Telemetry Hub")).toBeInTheDocument();
    expect(screen.queryByText("ESP32-C3 Ultra-Low-Power Battery Sensor (GPIO Wake)")).not.toBeInTheDocument();

    fireEvent.change(select, { target: { value: "esp32c3" } });
    expect(screen.getByText("ESP32-C3 Ultra-Low-Power Battery Sensor (GPIO Wake)")).toBeInTheDocument();

    fireEvent.change(select, { target: { value: "esp32c6" } });
    expect(screen.getByText("ESP32-C6 Wi-Fi 6 Industrial Modbus RTU Bridge")).toBeInTheDocument();
  });

  it("adapts DeepSleepNode, RtosTaskNode, UartNode, and AdcInNode per ESP chip", () => {
    // 1. ESP32-C3: GPIO Wakeup 0-5, Single-Core Core 0 lock, Serial1 only, ADC2 Wi-Fi warning on GPIO5
    useFlowStore.setState({
      selectedTargetId: "esp32c3",
      targets,
      nodes: [{ id: "w1", type: "wifi", position: { x: 0, y: 0 }, data: { ssid: "Net" } }],
    });
    const { rerender } = render(
      <ReactFlowProvider>
        <DeepSleepNode {...BASE_NODE_PROPS} id="ds1" data={{ sleepMode: "deep", sleepSeconds: 60 }} />
        <RtosTaskNode {...BASE_NODE_PROPS} id="rt1" data={{ coreId: 1 }} />
        <UartNode {...BASE_NODE_PROPS} id="ua1" data={{ uartPort: 1 }} />
        <AdcInNode {...BASE_NODE_PROPS} id="ad1" data={{ adcPin: 5 }} />
      </ReactFlowProvider>
    );

    expect(screen.getByText("GPIO Wakeup (0-5)")).toBeInTheDocument();
    const wakeSelect = screen.getByLabelText("External Wakeup Pin") as HTMLSelectElement;
    expect(Array.from(wakeSelect.options).map((o) => o.value)).toEqual(["", "0", "1", "2", "3", "4", "5"]);

    expect(screen.getByText("Single-Core (Core 0)")).toBeInTheDocument();
    const uartSelect = screen.getByLabelText("UART Hardware Port") as HTMLSelectElement;
    expect(Array.from(uartSelect.options).map((o) => o.value)).toEqual(["1"]);
    expect(screen.getByText(/belongs to ADC2 on ESP32-C3/i)).toBeInTheDocument();

    // 2. ESP32-C6: GPIO Wakeup 0-7, NO ADC2 warning on GPIO 5!
    act(() => {
      useFlowStore.setState({ selectedTargetId: "esp32c6" });
    });
    rerender(
      <ReactFlowProvider>
        <DeepSleepNode {...BASE_NODE_PROPS} id="ds1" data={{ sleepMode: "deep", sleepSeconds: 60 }} />
        <AdcInNode {...BASE_NODE_PROPS} id="ad1" data={{ adcPin: 5 }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText("GPIO Wakeup (0-7)")).toBeInTheDocument();
    expect(screen.queryByText(/belongs to ADC2/i)).not.toBeInTheDocument();

    // 3. ESP32-S3: Dual-core selector (Core 0 & Core 1) and Serial1/Serial2 options
    act(() => {
      useFlowStore.setState({ selectedTargetId: "esp32s3" });
    });
    rerender(
      <ReactFlowProvider>
        <RtosTaskNode {...BASE_NODE_PROPS} id="rt1" data={{ coreId: 1 }} />
        <UartNode {...BASE_NODE_PROPS} id="ua1" data={{ uartPort: 2 }} />
      </ReactFlowProvider>
    );
    expect(screen.getByLabelText("FreeRTOS Core Affinity")).toBeInTheDocument();
    const s3Uart = screen.getByLabelText("UART Hardware Port") as HTMLSelectElement;
    expect(Array.from(s3Uart.options).map((o) => o.value)).toEqual(["1", "2"]);
  });

  it("reconciles rtos_task, modbus_rtu, uart_node, and nested subflowNodes on target switch to esp32c3 and esp32c6", () => {
    for (const nextTarget of ["esp32c3", "esp32c6"] as const) {
      useFlowStore.setState({
        selectedTargetId: "esp32",
        isLocked: false,
        nodes: [
          { id: "rt_top", type: "rtos_task", position: { x: 0, y: 0 }, data: createDefaultNodeData("rtos_task", "esp32") },
          { id: "mb_top", type: "modbus_rtu", position: { x: 0, y: 0 }, data: createDefaultNodeData("modbus_rtu", "esp32") },
          { id: "ua_top", type: "uart_node", position: { x: 0, y: 0 }, data: createDefaultNodeData("uart_node", "esp32") },
          {
            id: "sf_1",
            type: "subflow",
            position: { x: 0, y: 0 },
            data: {
              label: "Nested Group",
              subflowNodes: [
                { id: "rt_nested", type: "rtos_task", data: { coreId: 1 } },
                { id: "mb_nested", type: "modbus_rtu", data: { uartPort: 2 } },
                { id: "ua_nested", type: "uart_node", data: { uartPort: 2 } },
              ],
            },
          },
        ],
      });

      act(() => {
        useFlowStore.getState().setSelectedTargetId(nextTarget);
      });

      const updated = useFlowStore.getState().nodes;
      expect(updated[0].data.coreId).toBe(0);
      expect(updated[1].data.uartPort).toBe(1);
      expect(updated[2].data.uartPort).toBe(1);
      const children = updated[3].data.subflowNodes ?? [];
      expect(children[0].data.coreId).toBe(0);
      expect(children[1].data.uartPort).toBe(1);
      expect(children[2].data.uartPort).toBe(1);
    }
  });

  it("shows one-click Fix controls on stale RtosTaskNode, ModbusRtuNode, and UartNode on esp32c3 and fixes stored fields", async () => {
    useFlowStore.setState({
      selectedTargetId: "esp32c3",
      targets,
      isLocked: false,
      nodes: [
        { id: "rt_stale", type: "rtos_task", position: { x: 0, y: 0 }, data: { coreId: 1 } },
        { id: "mb_stale", type: "modbus_rtu", position: { x: 0, y: 0 }, data: { uartPort: 2 } },
        { id: "ua_stale", type: "uart_node", position: { x: 0, y: 0 }, data: { uartPort: 2 } },
      ],
    });
    render(
      <ReactFlowProvider>
        <RtosTaskNode {...BASE_NODE_PROPS} id="rt_stale" data={{ coreId: 1 }} />
        <ModbusRtuNode {...BASE_NODE_PROPS} id="mb_stale" data={{ uartPort: 2 }} />
        <UartNode {...BASE_NODE_PROPS} id="ua_stale" data={{ uartPort: 2 }} />
      </ReactFlowProvider>
    );

    const fixSerialBtns = screen.getAllByRole("button", { name: /Fix -> Serial1/i });
    expect(fixSerialBtns).toHaveLength(2);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Fix -> Core 0/i }));
      fireEvent.click(fixSerialBtns[0]);
      fireEvent.click(fixSerialBtns[1]);
    });

    const after = useFlowStore.getState().nodes;
    expect(after.find((n) => n.id === "rt_stale")?.data.coreId).toBe(0);
    expect(after.find((n) => n.id === "mb_stale")?.data.uartPort).toBe(1);
    expect(after.find((n) => n.id === "ua_stale")?.data.uartPort).toBe(1);
  });

  it("exposes optional Root CA PEM input for HTTPS http_ota in OtaUpdateNode and updates caCert", async () => {
    useFlowStore.setState({
      selectedTargetId: "esp32s3",
      targets,
      nodes: [
        { id: "ota_https", type: "ota_update", position: { x: 0, y: 0 }, data: { otaMode: "http_ota", httpEndpoint: "https://ota.example.com/fw.bin", caCert: "" } },
      ],
    });
    const { rerender } = render(
      <ReactFlowProvider>
        <OtaUpdateNode {...BASE_NODE_PROPS} id="ota_https" data={{ otaMode: "http_ota", httpEndpoint: "http://192.168.1.10/fw.bin", caCert: "" }} />
      </ReactFlowProvider>
    );
    expect(screen.queryByLabelText(/Root CA Certificate/i)).not.toBeInTheDocument();

    rerender(
      <ReactFlowProvider>
        <OtaUpdateNode {...BASE_NODE_PROPS} id="ota_https" data={{ otaMode: "http_ota", httpEndpoint: "https://ota.example.com/fw.bin", caCert: "" }} />
      </ReactFlowProvider>
    );
    const caTextarea = screen.getByLabelText(/Root CA Certificate \(PEM, optional -- recommended for HTTPS\)/i);
    const samplePem = "-----BEGIN CERTIFICATE-----\nTEST_CA\n-----END CERTIFICATE-----";
    await act(async () => {
      fireEvent.change(caTextarea, { target: { value: samplePem } });
    });
    expect(useFlowStore.getState().nodes[0].data.caCert).toBe(samplePem);
  });

  it("recursively scans nested subflowNodes in PinoutView", () => {
    useFlowStore.setState({
      selectedTargetId: "esp32c6",
      targets,
      nodes: [
        {
          id: "sf_outer",
          type: "subflow",
          position: { x: 0, y: 0 },
          data: {
            label: "Sensor Subflow",
            subflowNodes: [
              { id: "inner_gpio", type: "gpio_out", data: { label: "Pump Relay", pin: 10 } },
              {
                id: "sf_inner",
                type: "subflow",
                data: {
                  subflowName: "I2C Bus",
                  subflowNodes: [{ id: "deep_i2c", type: "i2c_sensor", data: { label: "SHT31", i2cSda: 6, i2cScl: 7 } }],
                },
              },
            ],
          },
        },
      ],
    });
    render(<PinoutView />);
    expect(screen.getByText("Sensor Subflow / Pump Relay")).toBeInTheDocument();
    expect(screen.getByText("Sensor Subflow / I2C Bus / SHT31 (SDA)")).toBeInTheDocument();
    expect(screen.getByText("Sensor Subflow / I2C Bus / SHT31 (SCL)")).toBeInTheDocument();
  });
});
