import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ReactFlowProvider } from "@xyflow/react";
import { generateFirmware } from "../services/codegen";
import { executeSimulationTick } from "../components/simulation/nodeSimulators";
import { ModbusTcpNode } from "../components/nodes/ModbusTcpNode";
import { useFlowStore } from "../store/useFlowStore";
import type { FlowGraph } from "../types/graph";

const ESP_TARGETS = ["esp32", "esp32s3", "esp32c3", "esp32c6", "esp8266"] as const;

const BASE_NODE_PROPS = {
  selected: false,
  type: "modbus_tcp",
  zIndex: 0,
  isConnectable: true,
  positionAbsoluteX: 0,
  positionAbsoluteY: 0,
  dragging: false,
  draggable: true,
  selectable: true,
  deletable: true,
};

describe("Issue #24 — Modbus TCP & RTU Multi-Input Register Mapping", () => {
  beforeEach(() => {
    useFlowStore.setState({
      nodes: [],
      edges: [],
      validationReport: null,
      isLocked: false,
      editableFields: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("maps multiple GPIO inputs wired to legacy writeVal onto distinct holding registers across all 5 ESP targets", () => {
    for (const targetId of ESP_TARGETS) {
      const graph: FlowGraph = {
        targetId,
        nodes: [
          { id: "w1", type: "wifi", data: { ssid: "Plant", password: "Secret" } },
          { id: "di_1", type: "gpio_in", data: { label: "Pump\nRun", pin: 4, pull: "up" } },
          { id: "di_2", type: "gpio_in", data: { label: "Valve Open", pin: 5, pull: "up" } },
          { id: "deb_2", type: "debounce", data: { debounceMs: 50 } },
          {
            id: "mb_srv",
            type: "modbus_tcp",
            data: { modbusTcpMode: "server", tcpPort: 502, unitId: 1, startAddress: 100, regCount: 2 },
          },
        ],
        edges: [
          { id: "e1", source: "di_1", target: "mb_srv", targetHandle: "writeVal" },
          { id: "e2", source: "di_2", target: "deb_2" },
          { id: "e3", source: "deb_2", target: "mb_srv", targetHandle: "writeVal" },
        ],
      };

      const code = generateFirmware(graph).files.map((f) => f.content).join("\n");
      expect(code).toContain("uint16_t mbRegisters_mb_srv[2] = {0};");
      expect(code).toContain("void setModbusTcpWriteVal_mb_srv(float val, uint16_t regIdx = 0)");
      expect(code).toContain("mbRegisters_mb_srv[regIdx] = (uint16_t)val;");
      expect(code).toContain("setModbusTcpWriteVal_mb_srv(((raw_di_1) ? 1.0f : 0.0f), 0);");
      expect(code).toContain("setModbusTcpWriteVal_mb_srv(((debVal_deb_2) ? 1.0f : 0.0f), 1);");
      expect(code).not.toContain("mbWriteVal_mb_srv");
      expect(code).not.toContain("mbRegisters_mb_srv[0] = mbWriteVal_");
      expect(code).toContain("//   mbRegisters_mb_srv[0] (Addr 100) <- Pump Run (di_1)");
      expect(code).toContain("//   mbRegisters_mb_srv[1] (Addr 101) <- deb_2 (deb_2)");
    }
  });

  it("supports explicit indexed handles (writeVal_1, writeVal_2) and avoids collisions with mixed legacy handles", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "Plant", password: "Secret" } },
        { id: "di_a", type: "gpio_in", data: { label: "In A", pin: 4 } },
        { id: "di_b", type: "gpio_in", data: { label: "In B", pin: 5 } },
        { id: "di_c", type: "gpio_in", data: { label: "In C", pin: 13 } },
        { id: "mb_mix", type: "modbus_tcp", data: { modbusTcpMode: "server", startAddress: 10, regCount: 3 } },
      ],
      edges: [
        { id: "e1", source: "di_a", target: "mb_mix", targetHandle: "writeVal" },
        { id: "e2", source: "di_b", target: "mb_mix", targetHandle: "writeVal_2" },
        { id: "e3", source: "di_c", target: "mb_mix", targetHandle: "writeVal" },
      ],
    };

    const code = generateFirmware(graph).files.map((f) => f.content).join("\n");
    // di_b claims explicit index 2 first; di_a gets 0; di_c gets 1 (skipping 2)
    expect(code).toContain("setModbusTcpWriteVal_mb_mix(((raw_di_a) ? 1.0f : 0.0f), 0);");
    expect(code).toContain("setModbusTcpWriteVal_mb_mix(((raw_di_b) ? 1.0f : 0.0f), 2);");
    expect(code).toContain("setModbusTcpWriteVal_mb_mix(((raw_di_c) ? 1.0f : 0.0f), 1);");
  });

  it("generates per-register dirty tracking for Client FC06 and preserves full register bank for Client FC16", () => {
    const graph: FlowGraph = {
      targetId: "esp32s3",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "Plant", password: "Secret" } },
        { id: "di_1", type: "gpio_in", data: { pin: 4 } },
        { id: "di_2", type: "gpio_in", data: { pin: 5 } },
        {
          id: "mb_c06",
          type: "modbus_tcp",
          data: { modbusTcpMode: "client", serverIp: "10.0.0.5", modbusFunction: 6, startAddress: 40, regCount: 2 },
        },
        {
          id: "mb_c16",
          type: "modbus_tcp",
          data: { modbusTcpMode: "client", serverIp: "10.0.0.6", modbusFunction: 16, startAddress: 50, regCount: 2 },
        },
      ],
      edges: [
        { id: "e1", source: "di_1", target: "mb_c06", targetHandle: "writeVal" },
        { id: "e2", source: "di_2", target: "mb_c06", targetHandle: "writeVal_1" },
        { id: "e3", source: "di_1", target: "mb_c16", targetHandle: "writeVal" },
        { id: "e4", source: "di_2", target: "mb_c16", targetHandle: "writeVal_1" },
      ],
    };

    const code = generateFirmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("bool mbRegDirty_mb_c06[2] = {false};");
    expect(code).toContain("mbRegDirty_mb_c06[regIdx] = true;");
    expect(code).toContain("uint16_t regAddr = (uint16_t)(40U + i);");
    expect(code).toContain("mbRegDirty_mb_c06[i] = false;");
    expect(code).not.toContain("mbRegisters_mb_c16[0] = mbWriteVal_");
    expect(code).toContain("req[13 + i * 2] = (uint8_t)(mbRegisters_mb_c16[i] >> 8);");
  });

  it("auto-expands regCount when inputs exceed configured count and clamps at 16-bit address 65535", () => {
    const expandGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "Plant", password: "Secret" } },
        { id: "di_1", type: "gpio_in", data: { pin: 4 } },
        { id: "di_2", type: "gpio_in", data: { pin: 5 } },
        { id: "di_3", type: "gpio_in", data: { pin: 13 } },
        { id: "mb_exp", type: "modbus_tcp", data: { modbusTcpMode: "server", startAddress: 0, regCount: 1 } },
      ],
      edges: [
        { id: "e1", source: "di_1", target: "mb_exp", targetHandle: "writeVal" },
        { id: "e2", source: "di_2", target: "mb_exp", targetHandle: "writeVal" },
        { id: "e3", source: "di_3", target: "mb_exp", targetHandle: "writeVal" },
      ],
    };
    const expandCode = generateFirmware(expandGraph).files.map((f) => f.content).join("\n");
    expect(expandCode).toContain("uint16_t mbRegisters_mb_exp[3] = {0};");
    expect(expandCode).toContain("setModbusTcpWriteVal_mb_exp(((raw_di_3) ? 1.0f : 0.0f), 2);");

    const edgeBoundGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "Plant", password: "Secret" } },
        { id: "di_1", type: "gpio_in", data: { pin: 4 } },
        { id: "di_2", type: "gpio_in", data: { pin: 5 } },
        { id: "mb_top", type: "modbus_tcp", data: { modbusTcpMode: "server", startAddress: 65535, regCount: 5 } },
      ],
      edges: [
        { id: "e1", source: "di_1", target: "mb_top", targetHandle: "writeVal" },
        { id: "e2", source: "di_2", target: "mb_top", targetHandle: "writeVal" },
      ],
    };
    const topCode = generateFirmware(edgeBoundGraph).files.map((f) => f.content).join("\n");
    expect(topCode).toContain("uint16_t mbRegisters_mb_top[1] = {0};");
  });

  it("isolates multiple modbus_tcp nodes and flattens GPIO inputs through subflows without register collisions", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "w1", type: "wifi", data: { ssid: "Plant", password: "Secret" } },
        {
          id: "sub_io",
          type: "subflow",
          data: {
            subflowNodes: [
              { id: "s_di1", type: "gpio_in", data: { label: "Sub DI 1", pin: 4 } },
              { id: "s_di2", type: "gpio_in", data: { label: "Sub DI 2", pin: 5 } },
            ],
            subflowEdges: [],
            subflowInputs: [],
            subflowOutputs: [
              { id: "out::s_di1::out", label: "DI1", type: "digital", nodeId: "s_di1", handleId: "out" },
              { id: "out::s_di2::out", label: "DI2", type: "digital", nodeId: "s_di2", handleId: "out" },
            ],
          },
        },
        { id: "mb_a", type: "modbus_tcp", data: { modbusTcpMode: "server", tcpPort: 502, regCount: 2 } },
        {
          id: "mb_b",
          type: "modbus_tcp",
          data: { modbusTcpMode: "client", serverIp: "10.0.0.9", tcpPort: 502, modbusFunction: 16, regCount: 2 },
        },
      ],
      edges: [
        { id: "e1", source: "sub_io", sourceHandle: "out::s_di1::out", target: "mb_a", targetHandle: "writeVal" },
        { id: "e2", source: "sub_io", sourceHandle: "out::s_di2::out", target: "mb_a", targetHandle: "writeVal" },
        { id: "e3", source: "sub_io", sourceHandle: "out::s_di1::out", target: "mb_b", targetHandle: "writeVal" },
        { id: "e4", source: "sub_io", sourceHandle: "out::s_di2::out", target: "mb_b", targetHandle: "writeVal_1" },
      ],
    };

    const code = generateFirmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("uint16_t mbRegisters_mb_a[2] = {0};");
    expect(code).toContain("uint16_t mbRegisters_mb_b[2] = {0};");
    expect(code).toContain("setModbusTcpWriteVal_mb_a(((raw_s_di1) ? 1.0f : 0.0f), 0);");
    expect(code).toContain("setModbusTcpWriteVal_mb_a(((raw_s_di2) ? 1.0f : 0.0f), 1);");
    expect(code).toContain("setModbusTcpWriteVal_mb_b(((raw_s_di1) ? 1.0f : 0.0f), 0);");
    expect(code).toContain("setModbusTcpWriteVal_mb_b(((raw_s_di2) ? 1.0f : 0.0f), 1);");
  });

  it("maps multiple GPIO inputs onto sequential holding registers for modbus_rtu FC06 and keeps single-arg calls for FC03", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "di_1", type: "gpio_in", data: { pin: 4 } },
        { id: "di_2", type: "gpio_in", data: { pin: 5 } },
        { id: "rtu_w", type: "modbus_rtu", data: { slaveId: 1, functionCode: 6, registerAddr: 40001, registerCount: 2 } },
        { id: "rtu_r", type: "modbus_rtu", data: { slaveId: 2, functionCode: 3, registerAddr: 100, registerCount: 2 } },
      ],
      edges: [
        { id: "e1", source: "di_1", target: "rtu_w", targetHandle: "write_val" },
        { id: "e2", source: "di_2", target: "rtu_w", targetHandle: "write_val" },
        { id: "e3", source: "di_1", target: "rtu_r", targetHandle: "write_val" },
        { id: "e4", source: "di_2", target: "rtu_r", targetHandle: "write_val" },
      ],
    };

    const code = generateFirmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("uint16_t modbusWriteRegs_rtu_w[2] = {0};");
    expect(code).toContain("bool modbusRegDirty_rtu_w[2] = {false};");
    expect(code).toContain("void setModbusWriteVal_rtu_w(float val, uint16_t regOffset = 0)");
    expect(code).toContain("setModbusWriteVal_rtu_w(((raw_di_1) ? 1.0f : 0.0f), 0);");
    expect(code).toContain("setModbusWriteVal_rtu_w(((raw_di_2) ? 1.0f : 0.0f), 1);");
    expect(code).toContain("writeSingleRegister((uint16_t)(40001U + i), modbusWriteRegs_rtu_w[i])");
    expect(code).toContain("void setModbusWriteVal_rtu_r(float val)");
    expect(code).toContain("setModbusWriteVal_rtu_r(((raw_di_1) ? 1.0f : 0.0f));");
    expect(code).toContain("setModbusWriteVal_rtu_r(((raw_di_2) ? 1.0f : 0.0f));");
    expect(code).not.toContain("setModbusWriteVal_rtu_r(((raw_di_1) ? 1.0f : 0.0f),");
  });

  it("simulates multi-input Modbus TCP registers accurately without synthetic offset fabrication", () => {
    const nodes = [
      { id: "di_1", type: "gpio_in", data: { pin: 4 } },
      { id: "di_2", type: "gpio_in", data: { pin: 5 } },
      { id: "mb", type: "modbus_tcp", data: { modbusTcpMode: "server", startAddress: 0, regCount: 2 } },
    ];
    const edges = [
      { id: "e1", source: "di_1", target: "mb", targetHandle: "writeVal" },
      { id: "e2", source: "di_2", target: "mb", targetHandle: "writeVal" },
    ];

    const t1 = executeSimulationTick({
      nodes,
      edges,
      mockInputs: { di_1: { state: true }, di_2: { state: false } },
      prevNodeValues: {},
      tickCount: 1,
    });
    expect(t1.nodeValues.mb.reg0).toBe(1);
    expect(t1.nodeValues.mb.reg1).toBe(0);
    expect(t1.nodeValues.mb.registersJson).toBe("[1,0]");

    const t2 = executeSimulationTick({
      nodes,
      edges,
      mockInputs: { di_1: { state: true }, di_2: { state: true } },
      prevNodeValues: t1.nodeValues,
      tickCount: 2,
    });
    expect(t2.nodeValues.mb.registersJson).toBe("[1,1]");

    const explicit = executeSimulationTick({
      nodes: [
        { id: "adc_1", type: "adc_in", data: { adcPin: 34 } },
        { id: "mb_exp", type: "modbus_tcp", data: { modbusTcpMode: "server", regCount: 3 } },
      ],
      edges: [{ id: "e3", source: "adc_1", sourceHandle: "raw", target: "mb_exp", targetHandle: "writeVal_2" }],
      mockInputs: { adc_1: { voltage: 3.3 } },
      prevNodeValues: {},
      tickCount: 1,
    });
    expect(explicit.nodeValues.mb_exp.registers).toEqual([0, 0, 4095]);
    expect(explicit.nodeValues.mb_exp.registersJson).toBe("[0,0,4095]");

    const emptyServer = executeSimulationTick({
      nodes: [{ id: "mb_z", type: "modbus_tcp", data: { modbusTcpMode: "server", regCount: 3 } }],
      edges: [],
      mockInputs: {},
      prevNodeValues: {},
      tickCount: 3,
    });
    expect(emptyServer.nodeValues.mb_z.registers).toEqual([0, 0, 0]);
    expect(emptyServer.nodeValues.mb_z.registersJson).toBe("[0,0,0]");
  });

  it("renders dynamic write handles, live register map, auto-expand hint, and FC03 warning in ModbusTcpNode", () => {
    const mbData = {
      label: "PLC Bridge",
      modbusTcpMode: "client",
      serverIp: "192.168.1.50",
      tcpPort: 502,
      unitId: 1,
      modbusFunction: 3,
      startAddress: 0,
      regCount: 2,
    };

    useFlowStore.setState({
      nodes: [
        { id: "di_1", type: "gpio_in", position: { x: 0, y: 0 }, data: { label: "Door Sensor", pin: 4 } },
        { id: "di_2", type: "gpio_in", position: { x: 0, y: 80 }, data: { label: "Limit Switch", pin: 5 } },
        { id: "di_3", type: "gpio_in", position: { x: 0, y: 160 }, data: { label: "E-Stop", pin: 13 } },
        { id: "mb_ui", type: "modbus_tcp", position: { x: 250, y: 40 }, data: mbData },
      ],
      edges: [
        { id: "e1", source: "di_1", target: "mb_ui", targetHandle: "writeVal" },
        { id: "e2", source: "di_2", target: "mb_ui", targetHandle: "writeVal_1" },
        { id: "e3", source: "di_3", target: "mb_ui", targetHandle: "writeVal" },
      ],
    });

    const { container } = render(
      <ReactFlowProvider>
        <ModbusTcpNode {...BASE_NODE_PROPS} id="mb_ui" data={mbData} />
      </ReactFlowProvider>
    );

    expect(container.querySelector('[data-handleid="writeVal"]')).toBeInTheDocument();
    expect(container.querySelector('[data-handleid="writeVal_1"]')).toBeInTheDocument();
    expect(container.querySelector('[data-handleid="writeVal_2"]')).toBeInTheDocument();
    expect(screen.getByText(/Addr 0 \(reg\[0\]\) <- Door Sensor/)).toBeInTheDocument();
    expect(screen.getByText(/Addr 1 \(reg\[1\]\) <- Limit Switch/)).toBeInTheDocument();
    expect(screen.getByText(/Addr 2 \(reg\[2\]\) <- E-Stop/)).toBeInTheDocument();
    expect(screen.getByText(/Count auto-expanded to 3 in firmware/)).toBeInTheDocument();
    expect(screen.getByText(/FC03 is read-only/)).toBeInTheDocument();
  });
});
