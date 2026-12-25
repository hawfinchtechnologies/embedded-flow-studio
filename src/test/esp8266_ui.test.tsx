import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { ReactFlowProvider } from "@xyflow/react";
import { useFlowStore } from "../store/useFlowStore";
import { createDefaultNodeData } from "../store/flowDefaults";
import { generateFirmware } from "../services/codegen";
import { executeSimulationTick } from "../components/simulation/nodeSimulators";
import { Sidebar } from "../components/layout/Sidebar";
import { CodeExportModal } from "../components/codegen/CodeExportModal";
import { PinoutView } from "../components/canvas/PinoutView";
import { TemplateBrowserModal } from "../components/templates/TemplateBrowserModal";
import { AdcInNode } from "../components/nodes/AdcInNode";
import { DeepSleepNode } from "../components/nodes/DeepSleepNode";
import { GpioInNode } from "../components/nodes/GpioInNode";
import { OledDisplayNode } from "../components/nodes/OledDisplayNode";
import { ProcStatsNode } from "../components/nodes/ProcStatsNode";
import { SpiDeviceNode } from "../components/nodes/SpiDeviceNode";
import { UartNode } from "../components/nodes/UartNode";
import type { TargetDefinition } from "../types/device";

function makeEsp8266Target(): TargetDefinition {
  return {
    id: "esp8266",
    name: "ESP8266 (NodeMCU / D1 Mini)",
    family: "ESP8266",
    vendor: "Espressif Systems",
    architecture: "Xtensa LX106 Single-Core 80/160MHz",
    defaultBaudRate: 115200,
    supportedFlashModes: ["dio", "qio"],
    supportedFlashFrequencies: ["40m", "80m"],
    pins: [
      { number: 0, name: "GPIO0 (D3)", capabilities: ["GPIO", "PWM"], isInputOnly: false, isStrappingPin: true },
      { number: 2, name: "GPIO2 (D4)", capabilities: ["GPIO", "PWM"], isInputOnly: false, isStrappingPin: true },
      { number: 4, name: "GPIO4 (D2)", capabilities: ["GPIO", "PWM", "I2C_SDA"], isInputOnly: false, isStrappingPin: false },
      { number: 5, name: "GPIO5 (D1)", capabilities: ["GPIO", "PWM", "I2C_SCL"], isInputOnly: false, isStrappingPin: false },
      { number: 12, name: "GPIO12 (D6)", capabilities: ["GPIO", "PWM", "HSPI_MISO"], isInputOnly: false, isStrappingPin: false },
      { number: 13, name: "GPIO13 (D7)", capabilities: ["GPIO", "PWM", "HSPI_MOSI"], isInputOnly: false, isStrappingPin: false },
      { number: 14, name: "GPIO14 (D5)", capabilities: ["GPIO", "PWM", "HSPI_SCK"], isInputOnly: false, isStrappingPin: false },
      { number: 15, name: "GPIO15 (D8)", capabilities: ["GPIO", "PWM", "HSPI_CS"], isInputOnly: false, isStrappingPin: true },
      { number: 16, name: "GPIO16 (D0)", capabilities: ["GPIO", "WAKE_RST"], isInputOnly: false, isStrappingPin: false },
      { number: 17, name: "A0 (ADC0)", capabilities: ["ADC0", "ADC"], isInputOnly: true, isStrappingPin: false },
    ],
    supportedCapabilities: ["gpio", "adc", "pwm", "i2c", "spi", "uart_rs232", "rs485_modbus", "rf_sub1ghz", "wifi", "mqtt"],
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

describe("ESP8266 UI, Badges, Simulator, Templates & Node Cards", () => {
  const esp8266 = makeEsp8266Target();

  beforeEach(() => {
    useFlowStore.setState({
      selectedTargetId: "esp8266",
      targets: [esp8266],
      capabilities: [],
      nodes: [],
      edges: [],
      validationReport: null,
      isLocked: false,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("shows ESP32 Family Only badges on ble_notify and rtos_task in Sidebar when esp8266 is active", () => {
    render(<Sidebar />);
    const badges = screen.getAllByText("ESP32 Family Only");
    expect(badges.length).toBe(2);
  });

  it("simulates 10-bit ADC raw (<= 1023) and marks ble_notify/rtos_task unsupported on esp8266", () => {
    const res = executeSimulationTick({
      nodes: [
        { id: "a1", type: "adc_in", data: { adcPin: 17 } },
        { id: "b1", type: "ble_notify", data: {} },
        { id: "r1", type: "rtos_task", data: {} },
      ],
      edges: [],
      mockInputs: { a1: { voltage: 3.3 } },
      prevNodeValues: {},
      tickCount: 1,
      targetId: "esp8266",
    });
    expect(res.nodeValues.a1.raw).toBe(1023);
    expect(res.nodeValues.b1.unsupported).toBe(true);
    expect(res.nodeValues.r1.unsupported).toBe(true);
  });

  it("adapts AdcInNode, DeepSleepNode, GpioInNode, ProcStatsNode, and UartNode for esp8266 with one-click Fix controls", async () => {
    useFlowStore.setState({
      selectedTargetId: "esp8266",
      targets: [esp8266],
      nodes: [
        { id: "ad_stale", type: "adc_in", position: { x: 0, y: 0 }, data: { adcPin: 34, pin: 34 } },
        { id: "ds_stale", type: "deep_sleep", position: { x: 0, y: 0 }, data: { sleepMode: "deep", sleepSeconds: 60, wakePin: 4 } },
        { id: "in_stale", type: "gpio_in", position: { x: 0, y: 0 }, data: { pin: 4, pull: "down" } },
        { id: "ps_8266", type: "proc_stats", position: { x: 0, y: 0 }, data: { includeTemp: true } },
        { id: "ua_8266", type: "uart_node", position: { x: 0, y: 0 }, data: { baudRate: 9600 } },
      ],
    });

    render(
      <ReactFlowProvider>
        <AdcInNode {...BASE_NODE_PROPS} id="ad_stale" data={{ adcPin: 34, pin: 34 }} />
        <DeepSleepNode {...BASE_NODE_PROPS} id="ds_stale" data={{ sleepMode: "deep", sleepSeconds: 60, wakePin: 4 }} />
        <GpioInNode {...BASE_NODE_PROPS} id="in_stale" data={{ pin: 4, pull: "down" }} />
        <ProcStatsNode {...BASE_NODE_PROPS} id="ps_8266" data={{ includeTemp: true }} />
        <UartNode {...BASE_NODE_PROPS} id="ua_8266" data={{ baudRate: 9600 }} />
      </ReactFlowProvider>
    );

    expect(screen.getByText("10-bit SAR (0-1023)")).toBeInTheDocument();
    expect(screen.getByText(/Connect GPIO16 \(D0\) -> RST for timer wake/i)).toBeInTheDocument();
    expect(screen.getByText("Not available on ESP8266")).toBeInTheDocument();
    expect(screen.getByLabelText("CPU Temperature")).toBeDisabled();
    expect(screen.getByText("SoftwareSerial")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "DOWN" })).toBeDisabled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Fix -> A0 \(17\)/i }));
      fireEvent.click(screen.getByRole("button", { name: /Fix -> Clear Wake Pin/i }));
      fireEvent.click(screen.getByRole("button", { name: /Fix -> UP/i }));
    });

    const after = useFlowStore.getState().nodes;
    expect(after.find((n) => n.id === "ad_stale")?.data.adcPin).toBe(17);
    expect(after.find((n) => n.id === "ds_stale")?.data.wakePin).toBeUndefined();
    expect(after.find((n) => n.id === "in_stale")?.data.pull).toBe("up");
  });

  it("renders D1/D2/A0 in PinoutView, ESP8266 Board Manager URL in CodeExportModal, and filters ESP8266 templates", () => {
    expect(createDefaultNodeData("adc_in", "esp8266")).toMatchObject({ adcPin: 17, pin: 17 });
    expect(createDefaultNodeData("i2c_sensor", "esp8266")).toMatchObject({ i2cSda: 4, i2cScl: 5 });
    expect(createDefaultNodeData("ota_update", "esp8266").otaPort).toBe(8266);

    useFlowStore.setState({
      selectedTargetId: "esp8266",
      targets: [esp8266],
      nodes: [
        { id: "i2c", type: "i2c_sensor", position: { x: 0, y: 0 }, data: { label: "BMP280", i2cSda: 4, i2cScl: 5 } },
        { id: "adc", type: "adc_in", position: { x: 0, y: 0 }, data: { label: "Soil", adcPin: 17 } },
      ],
    });
    render(<PinoutView />);
    expect(screen.getByText("GPIO4 (D2)")).toBeInTheDocument();
    expect(screen.getByText("GPIO5 (D1)")).toBeInTheDocument();
    expect(screen.getByText("A0 (ADC0)")).toBeInTheDocument();
    cleanup();

    const generated = generateFirmware({ targetId: "esp8266", nodes: [], edges: [] });
    render(
      <CodeExportModal
        isOpen={true}
        onClose={() => {}}
        generatedCode={generated}
        portPath="/dev/ttyUSB0"
        target={esp8266}
        targetId="esp8266"
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Flash & Security Guide/i }));
    expect(screen.getByText(/package_esp8266com_index\.json/i)).toBeInTheDocument();
    cleanup();

    render(<TemplateBrowserModal isOpen={true} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Filter templates by target"), { target: { value: "esp8266" } });
    expect(screen.getByText("ESP8266 Smart Wi-Fi Environmental Node")).toBeInTheDocument();
    expect(screen.getByText("ESP8266 Battery Soil Monitor (Deep Sleep)")).toBeInTheDocument();
  });

  it("reconciles single-choice esp8266 constraints (adcPin, wakePin, pull, includeTemp, subflows) on target switch", () => {
    useFlowStore.setState({
      selectedTargetId: "esp32",
      isLocked: false,
      nodes: [
        { id: "a1", type: "adc_in", position: { x: 0, y: 0 }, data: { pin: 34, adcPin: 34 } },
        { id: "ds1", type: "deep_sleep", position: { x: 0, y: 0 }, data: { sleepMode: "deep", wakePin: 33 } },
        { id: "in4", type: "gpio_in", position: { x: 0, y: 0 }, data: { pin: 4, pull: "down" } },
        { id: "in16", type: "gpio_in", position: { x: 0, y: 0 }, data: { pin: 16, pull: "up" } },
        { id: "ps1", type: "proc_stats", position: { x: 0, y: 0 }, data: { includeTemp: true } },
        {
          id: "sf1",
          type: "subflow",
          position: { x: 0, y: 0 },
          data: {
            subflowNodes: [{ id: "sub_adc", type: "adc_in", data: { pin: 35, adcPin: 35 } }],
          },
        },
      ],
    });

    act(() => {
      useFlowStore.getState().setSelectedTargetId("esp8266");
    });

    const updated = useFlowStore.getState().nodes;
    expect(updated.find((n) => n.id === "a1")?.data.adcPin).toBe(17);
    expect(updated.find((n) => n.id === "ds1")?.data.wakePin).toBeUndefined();
    expect(updated.find((n) => n.id === "in4")?.data.pull).toBe("up");
    expect(updated.find((n) => n.id === "in16")?.data.pull).toBe("down");
    expect(updated.find((n) => n.id === "ps1")?.data.includeTemp).toBe(false);
    expect(updated.find((n) => n.id === "sf1")?.data.subflowNodes?.[0].data.adcPin).toBe(17);
  });

  it("reconciles hidden oled_display and spi_device bus pins (including subflows) across ESP target switches", () => {
    for (const fromTarget of ["esp32s3", "esp32c6", "esp32"] as const) {
      useFlowStore.setState({
        selectedTargetId: fromTarget,
        isLocked: false,
        nodes: [
          { id: "oled_top", type: "oled_display", position: { x: 0, y: 0 }, data: createDefaultNodeData("oled_display", fromTarget) },
          { id: "spi_top", type: "spi_device", position: { x: 0, y: 0 }, data: createDefaultNodeData("spi_device", fromTarget) },
          {
            id: "sf_bus",
            type: "subflow",
            position: { x: 0, y: 0 },
            data: {
              subflowNodes: [
                { id: "oled_sub", type: "oled_display", data: createDefaultNodeData("oled_display", fromTarget) },
                { id: "spi_sub", type: "spi_device", data: createDefaultNodeData("spi_device", fromTarget) },
              ],
            },
          },
        ],
      });

      act(() => {
        useFlowStore.getState().setSelectedTargetId("esp8266");
      });

      const on8266 = useFlowStore.getState().nodes;
      expect(on8266[0].data).toMatchObject({ i2cSda: 4, i2cScl: 5 });
      expect(on8266[1].data).toMatchObject({ spiClkPin: 14, spiMisoPin: 12, spiMosiPin: 13 });
      expect(on8266[2].data.subflowNodes?.[0].data).toMatchObject({ i2cSda: 4, i2cScl: 5 });
      expect(on8266[2].data.subflowNodes?.[1].data).toMatchObject({ spiClkPin: 14, spiMisoPin: 12, spiMosiPin: 13 });
    }

    // Switching esp8266 -> esp32c3 must normalize off ESP32-C3 forbidden flash pins (12-17)
    act(() => {
      useFlowStore.getState().setSelectedTargetId("esp32c3");
    });
    const onC3 = useFlowStore.getState().nodes;
    expect(onC3[0].data).toMatchObject({ i2cSda: 8, i2cScl: 9 });
    expect(onC3[1].data).toMatchObject({ spiClkPin: 4, spiMisoPin: 5, spiMosiPin: 6 });
    expect(onC3[2].data.subflowNodes?.[0].data).toMatchObject({ i2cSda: 8, i2cScl: 9 });
    expect(onC3[2].data.subflowNodes?.[1].data).toMatchObject({ spiClkPin: 4, spiMisoPin: 5, spiMosiPin: 6 });
  });

  it("recovers stale forbidden hidden bus pins on OledDisplayNode/SpiDeviceNode and diverged pin/adcPin on AdcInNode", async () => {
    useFlowStore.setState({
      selectedTargetId: "esp8266",
      targets: [esp8266],
      isLocked: false,
      nodes: [
        { id: "oled_stale", type: "oled_display", position: { x: 0, y: 0 }, data: { i2cSda: 8, i2cScl: 9 } },
        { id: "spi_stale", type: "spi_device", position: { x: 0, y: 0 }, data: { spiCsPin: 15, spiClkPin: 12, spiMisoPin: 13, spiMosiPin: 11 } },
        { id: "adc_div", type: "adc_in", position: { x: 0, y: 0 }, data: { pin: 34, adcPin: 17 } },
      ],
    });

    render(
      <ReactFlowProvider>
        <OledDisplayNode {...BASE_NODE_PROPS} id="oled_stale" data={{ i2cSda: 8, i2cScl: 9 }} />
        <SpiDeviceNode {...BASE_NODE_PROPS} id="spi_stale" data={{ spiCsPin: 15, spiClkPin: 12, spiMisoPin: 13, spiMosiPin: 11 }} />
        <AdcInNode {...BASE_NODE_PROPS} id="adc_div" data={{ pin: 34, adcPin: 17 }} />
      </ReactFlowProvider>
    );

    expect(screen.getByText(/Pin 34 unsupported for ADC on ESP8266/i)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Fix -> Default I2C/i }));
      fireEvent.click(screen.getByRole("button", { name: /Fix -> Default SPI/i }));
      fireEvent.click(screen.getByRole("button", { name: /Fix -> A0 \(17\)/i }));
    });

    const fixed = useFlowStore.getState().nodes;
    expect(fixed.find((n) => n.id === "oled_stale")?.data).toMatchObject({ i2cSda: 4, i2cScl: 5 });
    expect(fixed.find((n) => n.id === "spi_stale")?.data).toMatchObject({ spiClkPin: 14, spiMisoPin: 12, spiMosiPin: 13 });
    expect(fixed.find((n) => n.id === "adc_div")?.data).toMatchObject({ pin: 17, adcPin: 17 });

    // Also verify target-switch reconciliation normalizes diverged { pin: 34, adcPin: 17 }
    cleanup();
    useFlowStore.setState({
      selectedTargetId: "esp32",
      nodes: [{ id: "adc_div2", type: "adc_in", position: { x: 0, y: 0 }, data: { pin: 34, adcPin: 17 } }],
    });
    act(() => {
      useFlowStore.getState().setSelectedTargetId("esp8266");
    });
    expect(useFlowStore.getState().nodes[0].data).toMatchObject({ pin: 17, adcPin: 17 });
  });
});
