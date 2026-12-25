import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ReactFlowProvider } from "@xyflow/react";
import { ModbusRtuNode } from "../components/nodes/ModbusRtuNode";
import { useFlowStore } from "../store/useFlowStore";

const BASE_NODE_PROPS = {
  selected: false,
  type: "modbus_rtu",
  zIndex: 0,
  isConnectable: true,
  positionAbsoluteX: 0,
  positionAbsoluteY: 0,
  dragging: false,
  draggable: true,
  selectable: true,
  deletable: true,
};

describe("Issue #24 — ModbusRtuNode Multi-Input UI Parity", () => {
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

  it("renders dynamic write_val handles, live Register Map, and auto-expand hint for FC06", () => {
    const rtuData = {
      label: "RS485 Bridge",
      slaveId: 1,
      functionCode: 6,
      registerAddr: 40001,
      registerCount: 1,
    };

    useFlowStore.setState({
      nodes: [
        { id: "di_1", type: "gpio_in", position: { x: 0, y: 0 }, data: { label: "Pump Run", pin: 4 } },
        { id: "di_2", type: "gpio_in", position: { x: 0, y: 80 }, data: { label: "Valve Open", pin: 5 } },
        { id: "rtu_ui", type: "modbus_rtu", position: { x: 240, y: 40 }, data: rtuData },
      ],
      edges: [
        { id: "e1", source: "di_1", target: "rtu_ui", targetHandle: "write_val" },
        { id: "e2", source: "di_2", target: "rtu_ui", targetHandle: "write_val_1" },
      ],
    });

    const { container } = render(
      <ReactFlowProvider>
        <ModbusRtuNode {...BASE_NODE_PROPS} id="rtu_ui" data={rtuData} />
      </ReactFlowProvider>
    );

    expect(container.querySelector('[data-handleid="write_val"]')).toBeInTheDocument();
    expect(container.querySelector('[data-handleid="write_val_1"]')).toBeInTheDocument();
    expect(screen.getByText(/Addr 40001 \(reg\[0\]\) <- Pump Run/)).toBeInTheDocument();
    expect(screen.getByText(/Addr 40002 \(reg\[1\]\) <- Valve Open/)).toBeInTheDocument();
    expect(screen.getByText(/Count auto-expanded to 2 in firmware/)).toBeInTheDocument();
  });

  it("keeps single write_val handle and warns when inputs are wired to FC03 read-only mode", () => {
    const rtuData = {
      label: "RS485 Reader",
      slaveId: 2,
      functionCode: 3,
      registerAddr: 100,
      registerCount: 2,
    };

    useFlowStore.setState({
      nodes: [
        { id: "di_1", type: "gpio_in", position: { x: 0, y: 0 }, data: { label: "Sensor 1", pin: 4 } },
        { id: "rtu_r", type: "modbus_rtu", position: { x: 240, y: 40 }, data: rtuData },
      ],
      edges: [{ id: "e1", source: "di_1", target: "rtu_r", targetHandle: "write_val" }],
    });

    const { container } = render(
      <ReactFlowProvider>
        <ModbusRtuNode {...BASE_NODE_PROPS} id="rtu_r" data={rtuData} />
      </ReactFlowProvider>
    );

    expect(container.querySelector('[data-handleid="write_val"]')).toBeInTheDocument();
    expect(container.querySelector('[data-handleid="write_val_1"]')).not.toBeInTheDocument();
    expect(screen.getByText(/FC03 is read-only/)).toBeInTheDocument();
  });
});
