import { describe, it, expect, vi } from "vitest";
import type { Node, Edge } from "@xyflow/react";
import { generateEsp32Firmware } from "../services/codegen";
import { executeSimulationTick } from "../components/simulation/nodeSimulators";
import {
  groupNodesIntoSubflow,
  ungroupSubflow,
  flattenGraphWithSubflows,
} from "../components/nodes/subflowUtils";
import type { FlowGraph, FlowNodeData } from "../types/graph";

describe("Partial Nodes Codegen — IO, Logic & Subflows (interval_timer, adc_in, counter, modbus_rtu, spi_device, string_format, subflow)", () => {
  it("generates interval_timer enable start/stop and oneShot re-arm support", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "di_en", type: "gpio_in", data: { pin: 4, pull: "up" } },
        {
          id: "tmr_1",
          type: "interval_timer",
          data: { intervalMs: 1500, oneShot: true, startOnBoot: false },
        },
        { id: "do_1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "di_en", target: "tmr_1", targetHandle: "enable" },
        { id: "e2", source: "tmr_1", sourceHandle: "trigger", target: "do_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("bool timerRunning_tmr_1 = false;");
    expect(code).toContain("void setTimerEnabled_tmr_1(bool enabled)");
    expect(code).toContain("xTimerStart(timerHandle_tmr_1, 0);");
    expect(code).toContain("xTimerStop(timerHandle_tmr_1, 0);");
    expect(code).toContain("setTimerEnabled_tmr_1((raw_di_en));");
    expect(code).toContain("timerRunning_tmr_1 = false;");
  });

  it("generates adc_in with separate raw vs voltage handles and external trigger input", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "di_trig", type: "gpio_in", data: { pin: 4, pull: "up" } },
        { id: "adc_1", type: "adc_in", data: { adcPin: 34, samplesAvg: 8, voltageRef: 3.3 } },
        { id: "oled_1", type: "oled_display", data: { displayTitle: "ADC" } },
        { id: "pwm_1", type: "pwm_out", data: { pin: 18 } },
      ],
      edges: [
        { id: "e1", source: "di_trig", target: "adc_1", targetHandle: "trigger" },
        { id: "e2", source: "adc_1", sourceHandle: "voltage", target: "oled_1", targetHandle: "line_1" },
        { id: "e3", source: "adc_1", sourceHandle: "raw", target: "pwm_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("float adcVolt_adc_1 = readAdcVoltage_adc_1();");
    expect(code).toContain("uint16_t adcRaw_adc_1 = readAdcRaw_adc_1();");
    expect(code).toContain("writePwm_pwm_1((uint32_t)((float)adcRaw_adc_1));");
    expect(code).toContain("setOledLine1_oled_1(oledBuf);");
    expect(code).not.toContain("lastAdcPoll_adc_1");
  });

  it("generates counter reset input, overflow output, and simulates step + reset accurately", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "di_step", type: "gpio_in", data: { pin: 4, pull: "up" } },
        { id: "di_rst", type: "gpio_in", data: { pin: 5, pull: "up" } },
        { id: "cnt_1", type: "counter", data: { maxCount: 3, stepValue: 1, resetOnOverflow: true } },
        { id: "oled_cnt", type: "oled_display", data: { displayTitle: "Count" } },
        { id: "do_ovf", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "e1", source: "di_step", target: "cnt_1", targetHandle: "step" },
        { id: "e2", source: "di_rst", target: "cnt_1", targetHandle: "reset" },
        { id: "e3", source: "cnt_1", sourceHandle: "count", target: "oled_cnt", targetHandle: "line_1" },
        { id: "e4", source: "cnt_1", sourceHandle: "overflow", target: "do_ovf" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("resetCounter_cnt_1();");
    expect(code).toContain("stepCounter_cnt_1(&ovf_cnt_1)");
    expect(code).toContain("if (ovf_cnt_1)");
    expect(code).toContain("digitalWrite(PIN_DO_OVF, gpioOutVal ? HIGH : LOW);");

    const t1 = executeSimulationTick({
      nodes: graph.nodes,
      edges: graph.edges,
      mockInputs: { di_step: { state: true }, di_rst: { state: false } },
      prevNodeValues: { cnt_1: { count: 2 } },
      tickCount: 1,
    });
    expect(t1.nodeValues.cnt_1.count).toBe(0);
    expect(t1.nodeValues.cnt_1.overflow).toBe(true);

    const t2 = executeSimulationTick({
      nodes: graph.nodes,
      edges: graph.edges,
      mockInputs: { di_step: { state: false }, di_rst: { state: true } },
      prevNodeValues: { cnt_1: { count: 2 } },
      tickCount: 2,
    });
    expect(t2.nodeValues.cnt_1.count).toBe(0);
    expect(t2.nodeValues.cnt_1.overflow).toBe(false);
  });

  it("generates modbus_rtu with write_val (FC06), trigger input, and status routing on errors and success", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "adc_sp", type: "adc_in", data: { adcPin: 34 } },
        { id: "di_go", type: "gpio_in", data: { pin: 4, pull: "up" } },
        {
          id: "mod_w",
          type: "modbus_rtu",
          data: { slaveId: 2, functionCode: 6, registerAddr: 40010, dePin: 15 },
        },
        { id: "oled_st", type: "oled_display", data: { displayTitle: "Modbus" } },
        { id: "pub_val", type: "mqtt_pub", data: { broker: "broker.emqx.io", topic: "plc/val" } },
      ],
      edges: [
        { id: "e1", source: "adc_sp", target: "mod_w", targetHandle: "write_val" },
        { id: "e2", source: "di_go", target: "mod_w", targetHandle: "trigger" },
        { id: "e3", source: "mod_w", sourceHandle: "value", target: "pub_val" },
        { id: "e4", source: "mod_w", sourceHandle: "status", target: "oled_st", targetHandle: "line_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("void setModbusWriteVal_mod_w(float val)");
    expect(code).toContain("void triggerModbus_mod_w()");
    expect(code).toContain("setModbusWriteVal_mod_w(adcVolt_adc_sp);");
    expect(code).toContain("triggerModbus_mod_w();");
    expect(code).toContain("if (modbusTriggerPending_mod_w)");
    expect(code).not.toContain("lastModbusPoll_mod_w");
    expect(code).toContain("bool modOk_mod_w = pollModbus_mod_w();");
    expect(code).toContain("setOledLine1_oled_st(modbusStatus_mod_w);");
    expect(code).toContain("writeSingleRegister(40010, (uint16_t)modbusVal_mod_w)");
  });

  it("generates spi_device with trigger flush, cached data, status/bytesWritten outputs, and escaped path", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "tmr_sd", type: "interval_timer", data: { intervalMs: 5000 } },
        { id: "adc_1", type: "adc_in", data: { adcPin: 34 } },
        {
          id: "sd_1",
          type: "spi_device",
          data: { spiCsPin: 5, sdFileName: '/logs/"run".csv', maxFileSizeKb: 256, prependTimestamp: true },
        },
        { id: "do_ok", type: "gpio_out", data: { pin: 2 } },
        { id: "oled_bytes", type: "oled_display", data: { displayTitle: "SD" } },
      ],
      edges: [
        { id: "e1", source: "adc_1", target: "sd_1", targetHandle: "data" },
        { id: "e2", source: "tmr_sd", sourceHandle: "trigger", target: "sd_1", targetHandle: "trigger" },
        { id: "e3", source: "sd_1", sourceHandle: "status", target: "do_ok" },
        { id: "e4", source: "sd_1", sourceHandle: "bytesWritten", target: "oled_bytes", targetHandle: "line_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain('SD.open("/logs/\\"run\\".csv", FILE_APPEND)');
    expect(code).toContain("cacheSdData_sd_1(");
    expect(code).toContain("triggerSdFlush_sd_1();");
    expect(code).toContain("if (sdTriggerPending_sd_1)");
    expect(code).toContain("if (sdStatusDirty_sd_1)");
    expect(code).toContain("if (sdBytesDirty_sd_1)");
    expect(code).toContain("digitalWrite(PIN_DO_OK, gpioOutVal ? HIGH : LOW);");
    expect(code).toContain("(float)sdBytesWritten_sd_1");
  });

  it("generates string_format with persistent fmtSlots multi-slot retention, safe out-of-range clamp, and multi-slot simulation", () => {
    const graph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "adc_t", type: "adc_in", data: { adcPin: 34 } },
        { id: "adc_h", type: "adc_in", data: { adcPin: 35 } },
        {
          id: "fmt_1",
          type: "string_format",
          data: { inputCount: 2, precision: 1, template: '{"t":{{slot_0}},"h":{{slot_1}},"x":{{slot_5}}}' },
        },
        { id: "pub_1", type: "mqtt_pub", data: { broker: "broker.emqx.io", topic: "env/data" } },
      ],
      edges: [
        { id: "e1", source: "adc_t", sourceHandle: "voltage", target: "fmt_1", targetHandle: "slot_0" },
        { id: "e2", source: "adc_h", sourceHandle: "voltage", target: "fmt_1", targetHandle: "slot_1" },
        { id: "e3", source: "fmt_1", sourceHandle: "out", target: "pub_1" },
      ],
    };

    const code = generateEsp32Firmware(graph).files.map((f) => f.content).join("\n");
    expect(code).toContain("float fmtSlots_fmt_1[2] = {0};");
    expect(code).toContain("fmtSlots_fmt_1[0] = adcVolt_adc_t;");
    expect(code).toContain("fmtSlots_fmt_1[1] = adcVolt_adc_h;");
    expect(code).toContain("formatString_fmt_1(fmtPayload_fmt_1, sizeof(fmtPayload_fmt_1), fmtSlots_fmt_1[0], fmtSlots_fmt_1[1]);");
    expect(code).toContain(", slot_0, slot_1, 0.0f);");
    expect(code).not.toContain("slot_5");

    const sim1 = executeSimulationTick({
      nodes: graph.nodes,
      edges: graph.edges,
      mockInputs: { adc_t: { voltage: 2.5 }, adc_h: { voltage: 1.2 } },
      prevNodeValues: {},
      tickCount: 1,
    });
    expect(sim1.nodeValues.fmt_1.out).toBe('{"t":2.5,"h":1.2,"x":0}');
  });

  it("preserves underscored node IDs, underscored handles, legacy sockets, and nested subflows across group/flatten/ungroup", () => {
    const nodes: Node<FlowNodeData>[] = [
      { id: "node_di_1", type: "gpio_in", position: { x: 0, y: 0 }, data: { pin: 4, label: "Input 1" } },
      { id: "node_adc_1", type: "adc_in", position: { x: 0, y: 100 }, data: { adcPin: 34, label: "ADC 1" } },
      { id: "node_fmt_1", type: "string_format", position: { x: 200, y: 0 }, data: { inputCount: 2, template: "{{slot_0}}" } },
      { id: "node_mod_1", type: "modbus_rtu", position: { x: 200, y: 100 }, data: { functionCode: 6 } },
      { id: "node_oled_1", type: "oled_display", position: { x: 400, y: 0 }, data: { displayTitle: "OLED" } },
    ];
    const edges: Edge[] = [
      { id: "e1", source: "node_adc_1", sourceHandle: "voltage", target: "node_fmt_1", targetHandle: "slot_0" },
      { id: "e2", source: "node_adc_1", sourceHandle: "raw", target: "node_mod_1", targetHandle: "write_val" },
      { id: "e3", source: "node_di_1", target: "node_mod_1", targetHandle: "trigger" },
      { id: "e4", source: "node_fmt_1", sourceHandle: "out", target: "node_oled_1", targetHandle: "line_1" },
    ];

    const grouped = groupNodesIntoSubflow(nodes, edges, ["node_fmt_1", "node_mod_1"], "Inner Sub");
    const subNode = grouped.newNodes.find((n) => n.id === grouped.subflowId)!;
    expect(subNode.data.subflowInputs?.every((s) => s.nodeId && s.id.startsWith("in::"))).toBe(true);

    // Group outer nested subflow containing Inner Sub + node_oled_1
    const nested = groupNodesIntoSubflow(grouped.newNodes, grouped.newEdges, [grouped.subflowId, "node_oled_1"], "Outer Sub");
    const flat = flattenGraphWithSubflows({
      targetId: "esp32",
      nodes: nested.newNodes.map((n) => ({ id: n.id, type: n.type || "unknown", position: n.position, data: n.data })),
      edges: nested.newEdges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle || undefined,
        target: e.target,
        targetHandle: e.targetHandle || undefined,
      })),
    });

    expect(flat.nodes.some((n) => n.type === "subflow")).toBe(false);
    expect(flat.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: "node_adc_1", sourceHandle: "voltage", target: "node_fmt_1", targetHandle: "slot_0" }),
        expect.objectContaining({ source: "node_adc_1", sourceHandle: "raw", target: "node_mod_1", targetHandle: "write_val" }),
        expect.objectContaining({ source: "node_fmt_1", sourceHandle: "out", target: "node_oled_1", targetHandle: "line_1" }),
      ])
    );

    const ungrouped = ungroupSubflow(grouped.newNodes, grouped.newEdges, grouped.subflowId);
    expect(ungrouped.newEdges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: "node_adc_1", target: "node_fmt_1", targetHandle: "slot_0" }),
        expect.objectContaining({ source: "node_fmt_1", sourceHandle: "out", target: "node_oled_1", targetHandle: "line_1" }),
      ])
    );

    // Legacy underscore socket recovery (no nodeId metadata, old `in_node_oled_1_line_1` format)
    const legacyGraph: FlowGraph = {
      targetId: "esp32",
      nodes: [
        { id: "node_di_1", type: "gpio_in", data: { pin: 4 } },
        {
          id: "sub_legacy",
          type: "subflow",
          data: {
            subflowNodes: [
              { id: "node_deb_1", type: "debounce", data: { debounceMs: 50 } },
              { id: "node_oled_1", type: "oled_display", data: { displayTitle: "L" } },
            ],
            subflowEdges: [{ id: "se1", source: "node_deb_1", target: "node_oled_1", targetHandle: "line_1" }],
            subflowInputs: [{ id: "in_node_deb_1_in", label: "Deb", type: "digital" }],
            subflowOutputs: [{ id: "out_node_oled_1_line_1", label: "Oled", type: "string" }],
          },
        },
        { id: "node_do_1", type: "gpio_out", data: { pin: 2 } },
      ],
      edges: [
        { id: "le1", source: "node_di_1", target: "sub_legacy", targetHandle: "in_node_deb_1_in" },
        { id: "le2", source: "sub_legacy", sourceHandle: "out_node_oled_1_line_1", target: "node_do_1" },
      ],
    };

    const flatLegacy = flattenGraphWithSubflows(legacyGraph);
    expect(flatLegacy.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: "node_di_1", target: "node_deb_1", targetHandle: undefined }),
        expect.objectContaining({ source: "node_oled_1", sourceHandle: "line_1", target: "node_do_1" }),
      ])
    );
  });

  it("generates collision-free subflow IDs for same-ms sibling and nested groups and preserves siblings on ungroup", () => {
    const fixedNow = 1796416463180;
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(fixedNow);
    try {
      const nodes: Node<FlowNodeData>[] = [
        { id: "node_a_1", type: "gpio_in", position: { x: 0, y: 0 }, data: { pin: 4 } },
        { id: "node_a_2", type: "gpio_out", position: { x: 100, y: 0 }, data: { pin: 2 } },
        { id: "node_b_1", type: "gpio_in", position: { x: 0, y: 100 }, data: { pin: 5 } },
        { id: "node_b_2", type: "gpio_out", position: { x: 100, y: 100 }, data: { pin: 12 } },
        { id: "node_c_1", type: "oled_display", position: { x: 200, y: 100 }, data: { displayTitle: "C" } },
      ];
      const edges: Edge[] = [
        { id: "ea", source: "node_a_1", target: "node_a_2" },
        { id: "eb", source: "node_b_1", target: "node_b_2" },
      ];

      const s1 = groupNodesIntoSubflow(nodes, edges, ["node_a_1", "node_a_2"], "SubA");
      const s2 = groupNodesIntoSubflow(s1.newNodes, s1.newEdges, ["node_b_1", "node_b_2"], "SubB");
      expect(s1.subflowId).not.toBe(s2.subflowId);

      const nested = groupNodesIntoSubflow(s2.newNodes, s2.newEdges, [s2.subflowId, "node_c_1"], "OuterB");
      expect(nested.subflowId).not.toBe(s1.subflowId);
      expect(nested.subflowId).not.toBe(s2.subflowId);

      const afterUngroupA = ungroupSubflow(s2.newNodes, s2.newEdges, s1.subflowId);
      const remainingSubB = afterUngroupA.newNodes.find((n) => n.id === s2.subflowId);
      expect(remainingSubB).toBeDefined();
      expect(remainingSubB?.data.subflowNodes?.map((n) => n.id)).toEqual(["node_b_1", "node_b_2"]);
      expect(afterUngroupA.newNodes.map((n) => n.id)).toEqual(
        expect.arrayContaining(["node_a_1", "node_a_2", s2.subflowId, "node_c_1"])
      );
    } finally {
      nowSpy.mockRestore();
    }
  });
});
