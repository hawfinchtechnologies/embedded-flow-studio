import type { FlowNode, FlowEdge } from "../../types/graph";
import type { EdgeSimValue } from "../../types/simulation";
import { buildMqttPubSimOutput, parseMqttBoolPayload } from "./mqttSimHelpers";
import { buildModbusTcpSimOutput } from "./modbusSimHelpers";

export interface TickParams {
  nodes: FlowNode[];
  edges: FlowEdge[];
  mockInputs: Record<string, Record<string, unknown>>;
  prevNodeValues: Record<string, Record<string, unknown>>;
  tickCount: number;
  targetId?: string;
}

export interface TickResult {
  nodeValues: Record<string, Record<string, unknown>>;
  edgeValues: Record<string, EdgeSimValue>;
  activeEdgeIds: string[];
}

export function executeSimulationTick(params: TickParams): TickResult {
  const { nodes, edges, mockInputs, prevNodeValues, tickCount, targetId } = params;
  const isEsp8266 = targetId === "esp8266";
  const adcMaxRaw = isEsp8266 ? 1023 : 4095;
  const nodeValues: Record<string, Record<string, unknown>> = {};
  const edgeValues: Record<string, EdgeSimValue> = {};
  const activeEdgeIds: string[] = [];
  const now = Date.now();

  // Helper to read incoming values to a target node
  const getIncomingValues = (targetNodeId: string) => {
    return edges
      .filter((e) => e.target === targetNodeId)
      .map((e) => ({
        edgeId: e.id,
        sourceId: e.source,
        sourceHandle: e.sourceHandle || "default",
        targetHandle: e.targetHandle || "default",
        val: nodeValues[e.source]?.[e.sourceHandle || "default"] ?? prevNodeValues[e.source]?.[e.sourceHandle || "default"],
      }));
  };

  for (const node of nodes) {
    const prev = prevNodeValues[node.id] || {};
    const mock = mockInputs[node.id] || {};
    const incoming = getIncomingValues(node.id);
    const out: Record<string, unknown> = {};

    switch (node.type) {
      case "gpio_in": {
        const state = mock.state !== undefined ? Boolean(mock.state) : true;
        out.value = state; out.out = state; out.default = state;
        break;
      }
      case "debounce": {
        const state = Boolean(incoming[0]?.val ?? mock.state ?? false);
        out.out = state; out.value = state; out.default = state;
        break;
      }
      case "adc_in": {
        const voltage = mock.voltage !== undefined
          ? Number(mock.voltage)
          : Number((1.65 + 1.2 * Math.sin((tickCount * Math.PI) / 8)).toFixed(2));
        out.voltage = voltage;
        out.raw = Math.round((voltage / 3.3) * adcMaxRaw);
        out.default = voltage;
        break;
      }
      case "interval_timer": {
        const intervalTicks = Math.max(1, Math.round((node.data.intervalMs || 1000) / 1000));
        const fired = tickCount % intervalTicks === 0;
        out.tick = fired;
        out.default = fired;
        break;
      }
      case "math_map": {
        const inMin = node.data.inMin ?? 0;
        const inMax = node.data.inMax ?? 4095;
        const outMin = node.data.outMin ?? 0;
        const outMax = node.data.outMax ?? 100;
        const inVal = Number(incoming[0]?.val ?? mock.inVal ?? inMin);
        let mapped = outMin + ((inVal - inMin) * (outMax - outMin)) / (inMax - inMin || 1);
        if (node.data.clamp) {
          mapped = Math.max(Math.min(outMin, outMax), Math.min(Math.max(outMin, outMax), mapped));
        }
        out.result = Number(mapped.toFixed(2));
        out.default = out.result;
        break;
      }
      case "threshold": {
        const th = node.data.threshold ?? 50;
        const op = node.data.operator ?? ">=";
        const inVal = Number(incoming[0]?.val ?? mock.inVal ?? 0);
        let passed = false;
        if (op === ">") passed = inVal > th;
        else if (op === "<") passed = inVal < th;
        else if (op === ">=") passed = inVal >= th;
        else if (op === "<=") passed = inVal <= th;
        else if (op === "==") passed = inVal === th;
        else if (op === "!=") passed = inVal !== th;
        out.passed = passed;
        out.default = passed;
        break;
      }
      case "signal_filter": {
        const alpha = node.data.alpha ?? 0.3;
        const inVal = Number(incoming[0]?.val ?? mock.inVal ?? 0);
        const prevFiltered = Number(prev.filtered ?? inVal);
        const filtered = Number((alpha * inVal + (1 - alpha) * prevFiltered).toFixed(2));
        out.filtered = filtered;
        out.default = filtered;
        break;
      }
      case "rate_limiter": {
        const inVal = Number(incoming[0]?.val ?? mock.inVal ?? 0);
        const mode = String(node.data.mode || "rate");
        if (mode === "hysteresis") {
          const upper = Number(node.data.upperThreshold ?? 25);
          const lower = Number(node.data.lowerThreshold ?? 20);
          let hystState = Boolean(prev.hystState ?? false);
          if (inVal >= upper) {
            hystState = true;
          } else if (inVal <= lower) {
            hystState = false;
          }
          out.output = hystState ? 1 : 0;
          out.hystState = hystState;
          out.default = out.output;
        } else {
          const minIntervalMs = Number(node.data.minIntervalMs ?? 500);
          const minTicks = Math.max(1, Math.round(minIntervalMs / 50));
          const lastEmitTick = prev.lastEmitTick !== undefined ? Number(prev.lastEmitTick) : -minTicks;
          if (tickCount - lastEmitTick >= minTicks) {
            out.output = inVal;
            out.lastEmitTick = tickCount;
            out.lastVal = inVal;
            out.throttled = false;
          } else {
            out.output = prev.lastVal !== undefined ? Number(prev.lastVal) : inVal;
            out.lastEmitTick = lastEmitTick;
            out.lastVal = out.output;
            out.throttled = true;
          }
          out.default = out.output;
        }
        break;
      }
      case "logic_gate": {
        const gate = (node.data.gateType || "AND").toUpperCase();
        const bools = incoming.map((i) => Boolean(i.val));
        let res = false;
        if (gate === "AND") res = bools.length > 0 && bools.every(Boolean);
        else if (gate === "OR") res = bools.some(Boolean);
        else if (gate === "NAND") res = !(bools.length > 0 && bools.every(Boolean));
        else if (gate === "NOR") res = !bools.some(Boolean);
        else if (gate === "XOR") res = bools.filter(Boolean).length % 2 === 1;
        out.result = res;
        out.default = res;
        break;
      }
      case "latch": {
        const setTrig = incoming.find((i) => i.targetHandle === "set")?.val;
        const resetTrig = incoming.find((i) => i.targetHandle === "reset")?.val;
        let q = Boolean(prev.state ?? false);
        if (Boolean(resetTrig)) q = false;
        else if (Boolean(setTrig)) q = true;
        out.state = q;
        out.notState = !q;
        out.default = q;
        break;
      }
      case "counter": {
        const prevCount = Number(prev.count ?? 0);
        const max = node.data.maxCount ?? 100;
        const step = Number(node.data.stepValue ?? 1) || 1;
        const resetOver = node.data.resetOnOverflow ?? true;
        const resetTrig = incoming.find((i) => i.targetHandle === "reset")?.val;
        const stepTrig = incoming.find(
          (i) => i.targetHandle === "step" || i.targetHandle === "increment" || i.targetHandle === "default"
        )?.val;
        let count = prevCount;
        let overflow = false;
        if (Boolean(resetTrig)) {
          count = 0;
        } else if (Boolean(stepTrig) || incoming.length === 0) {
          count += step;
          if (count >= max) {
            overflow = true;
            count = resetOver ? 0 : max;
          }
        }
        out.count = count;
        out.overflow = overflow;
        out.default = count;
        break;
      }
      case "string_format": {
        const template = node.data.template || "Val: {{slot_0}}";
        const inputCount = Math.max(1, Math.min(4, Number(node.data.inputCount ?? 2)));
        const prevSlots = Array.isArray(prev.slots) ? [...(prev.slots as unknown[])] : [];
        const slots: unknown[] = Array.from({ length: inputCount }, (_, idx) => prevSlots[idx] ?? 0);
        for (const inc of incoming) {
          const m = inc.targetHandle.match(/^slot_(\d+)$/);
          const idx = m ? Math.max(0, Math.min(inputCount - 1, parseInt(m[1], 10))) : 0;
          if (inc.val !== undefined) {
            slots[idx] = inc.val;
          }
        }
        const text = template.replace(/\{\{slot_(\d+)\}\}/g, (_m, idxStr) => {
          const idx = parseInt(idxStr, 10);
          return idx >= 0 && idx < slots.length ? String(slots[idx]) : "0";
        });
        out.slots = slots;
        out.out = text;
        out.text = text;
        out.default = text;
        break;
      }
      case "ble_notify": {
        if (isEsp8266) {
          out.unsupported = true;
          out.status = "UNSUPPORTED_ON_ESP8266";
          out.default = false;
          break;
        }
        out.default = incoming[0]?.val ?? true;
        break;
      }
      case "rtos_task": {
        if (isEsp8266) {
          out.unsupported = true;
          out.status = "UNSUPPORTED_ON_ESP8266";
          out.tick = false;
          out.enabled = false;
          out.default = false;
          break;
        }
        const enableEdge = incoming.find((i) => i.targetHandle === "enable") ?? incoming[0];
        const enabled = incoming.length > 0 ? Boolean(enableEdge?.val) : true;
        const periodTicks = Math.max(1, Math.round(Number(node.data.taskDelayMs ?? 50) / 50));
        const fired = enabled && tickCount % periodTicks === 0;
        out.tick = fired;
        out.enabled = enabled;
        out.default = fired;
        break;
      }
      case "deep_sleep": {
        const trigEdge = incoming.find((i) => i.targetHandle === "trigger") ?? incoming[0];
        const sleeping = incoming.length > 0 ? Boolean(trigEdge?.val) : true;
        out.sleeping = sleeping;
        out.sleepMode = node.data.sleepMode === "light" ? "light" : "deep";
        out.default = sleeping;
        break;
      }
      case "esp_now": {
        const role = String(node.data.espNowRole ?? "both");
        const txIn = incoming.find((i) => i.targetHandle === "payload")?.val ?? incoming[0]?.val;
        const rxVal =
          role === "sender"
            ? ""
            : mock.received !== undefined
              ? String(mock.received)
              : txIn !== undefined
                ? String(txIn)
                : `espnow_pkt_${tickCount}`;
        out.received = rxVal;
        out.sent = role !== "receiver" && txIn !== undefined ? String(txIn) : "";
        out.default = rxVal;
        break;
      }
      case "ota_update": {
        const mode = String(node.data.otaMode ?? "arduino_ota");
        const trigIn = Boolean(
          incoming.find((i) => i.targetHandle === "trigger")?.val ?? incoming[0]?.val ?? false
        );
        const status =
          mock.status !== undefined
            ? String(mock.status)
            : mode === "http_ota"
              ? trigIn
                ? "UP_TO_DATE"
                : "READY"
              : "LISTENING";
        out.status = status;
        out.default = status;
        break;
      }
      case "modbus_tcp": {
        Object.assign(
          out,
          buildModbusTcpSimOutput(node, nodes, edges, incoming, prev, mock, tickCount)
        );
        break;
      }
      case "mqtt_pub":
      case "mqtt_tls": {
        const payload = buildMqttPubSimOutput(node, nodes, edges, incoming, mockInputs);
        out.payload = payload; out.default = payload;
        break;
      }
      case "mqtt_sub": {
        const msg = String(mock.payload ?? mock.message ?? incoming[0]?.val ?? "1");
        out.payload = msg; out.trigger = true; out.default = msg;
        break;
      }
      case "gpio_out": {
        const state = parseMqttBoolPayload(incoming[0]?.val ?? false);
        out.state = state; out.default = state;
        break;
      }
      case "pwm_out": {
        const inVal = incoming[0]?.val ?? false;
        out.state = inVal; out.default = inVal;
        break;
      }
      default: {
        out.default = incoming[0]?.val ?? true;
        break;
      }
    }

    nodeValues[node.id] = out;
  }

  // Populate active edges and values
  for (const edge of edges) {
    const srcOut = nodeValues[edge.source];
    if (srcOut) {
      const handle = edge.sourceHandle || "default";
      const val = srcOut[handle] ?? srcOut.default;
      edgeValues[edge.id] = { edgeId: edge.id, value: val, timestamp: now };
      if (val !== undefined && val !== false && val !== null && val !== 0) {
        activeEdgeIds.push(edge.id);
      }
    }
  }

  return { nodeValues, edgeValues, activeEdgeIds };
}
