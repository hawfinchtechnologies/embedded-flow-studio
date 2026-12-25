import type { FlowEdge, FlowGraph, FlowNode } from "../../types/graph";
import { getCustomTransformFuncName } from "./custom_code";
import {
  generateJsonExtractSnippet,
  generateMathMapSnippet,
  generateThresholdSnippet,
  sanitizeId,
} from "./data_logic";
import { sanitizeAdcId } from "./adc_in";
import { sanitizeModbusId } from "./modbus";
import { sanitizeFilterId } from "./signal_filter";
import { sanitizeFormatId } from "./string_format";
import { sanitizeRateId } from "./rate_limiter";
import { sanitizeLogicId } from "./logic_nodes";
import { sanitizeI2cId } from "./i2c_sensor";
import {
  type SignalValue,
  asFloatExpr,
  asBoolExpr,
  emitTextArg,
  emitSignalTarget,
} from "./signal_targets";

export type { SignalValue };
export { asFloatExpr, asBoolExpr, emitTextArg, emitSignalTarget };

export function routeDownstreamSignal(
  graph: FlowGraph,
  sourceNodeId: string,
  signal: SignalValue,
  indent: string,
  lines: string[],
  visited: Set<string> = new Set(),
  sourceHandleFilter?: string
): void {
  const nextVisited = new Set(visited);
  nextVisited.add(sourceNodeId);

  const outEdges = graph.edges.filter(
    (e) =>
      e.source === sourceNodeId &&
      (!sourceHandleFilter || !e.sourceHandle || e.sourceHandle === sourceHandleFilter)
  );

  for (const edge of outEdges) {
    routeFromEdge(graph, edge, signal, indent, lines, nextVisited);
  }
}

export function routeI2cDownstream(
  graph: FlowGraph,
  sensorNode: FlowNode,
  indent: string,
  lines: string[]
): void {
  const cleanId = sanitizeI2cId(sensorNode.id);
  const visited = new Set<string>([sensorNode.id]);
  const outEdges = graph.edges.filter((e) => e.source === sensorNode.id);

  for (const edge of outEdges) {
    const sig: SignalValue =
      edge.sourceHandle === "json"
        ? { kind: "string", expr: `i2cJson_${cleanId}`, stringExpr: `i2cJson_${cleanId}` }
        : { kind: "float", expr: `i2cVal_${cleanId}`, stringExpr: `i2cJson_${cleanId}` };
    routeFromEdge(graph, edge, sig, indent, lines, visited);
  }
}

export function emitAdcPipeline(
  graph: FlowGraph,
  adcNode: FlowNode,
  indent: string,
  lines: string[],
  visited: Set<string> = new Set()
): void {
  const cleanAdcId = sanitizeAdcId(adcNode.id);
  const nextVisited = new Set(visited);
  nextVisited.add(adcNode.id);

  const outEdges = graph.edges.filter((e) => e.source === adcNode.id);
  const needsRaw = outEdges.some((e) => e.sourceHandle === "raw");
  const needsVolt = outEdges.length === 0 || outEdges.some((e) => e.sourceHandle !== "raw");

  const voltVar = `adcVolt_${cleanAdcId}`;
  const rawVar = `adcRaw_${cleanAdcId}`;
  if (needsVolt) lines.push(`${indent}float ${voltVar} = readAdcVoltage_${cleanAdcId}();`);
  if (needsRaw) lines.push(`${indent}uint16_t ${rawVar} = readAdcRaw_${cleanAdcId}();`);

  let voltUsed = false;
  let rawUsed = false;
  for (const edge of outEdges) {
    const before = lines.length;
    if (edge.sourceHandle === "raw") {
      routeFromEdge(graph, edge, { kind: "float", expr: `(float)${rawVar}` }, indent, lines, nextVisited);
      if (lines.slice(before).some((l) => l.includes(rawVar))) rawUsed = true;
    } else {
      routeFromEdge(graph, edge, { kind: "float", expr: voltVar }, indent, lines, nextVisited);
      if (lines.slice(before).some((l) => l.includes(voltVar))) voltUsed = true;
    }
  }

  if (needsVolt && !voltUsed) lines.push(`${indent}(void)${voltVar};`);
  if (needsRaw && !rawUsed) lines.push(`${indent}(void)${rawVar};`);
}

export function emitModbusRtuPollAndRoute(
  graph: FlowGraph,
  modNode: FlowNode,
  indent: string,
  lines: string[],
  visited: Set<string> = new Set()
): void {
  const cleanModId = sanitizeModbusId(modNode.id);
  const nextVisited = new Set(visited);
  nextVisited.add(modNode.id);

  const statusEdges = graph.edges.filter(
    (e) => e.source === modNode.id && e.sourceHandle === "status"
  );
  const valueEdges = graph.edges.filter(
    (e) => e.source === modNode.id && e.sourceHandle !== "status"
  );

  if (statusEdges.length === 0) {
    lines.push(
      `${indent}if (pollModbus_${cleanModId}()) {`,
      `${indent}  Serial.printf("[MODBUS] Slave read value: %.2f\\n", modbusVal_${cleanModId});`
    );
    for (const edge of valueEdges) {
      routeFromEdge(graph, edge, { kind: "float", expr: `modbusVal_${cleanModId}` }, indent + "  ", lines, nextVisited);
    }
    lines.push(`${indent}}`);
    return;
  }

  lines.push(
    `${indent}bool modOk_${cleanModId} = pollModbus_${cleanModId}();`,
    `${indent}if (modOk_${cleanModId}) {`,
    `${indent}  Serial.printf("[MODBUS] Slave read value: %.2f\\n", modbusVal_${cleanModId});`
  );
  for (const edge of valueEdges) {
    routeFromEdge(graph, edge, { kind: "float", expr: `modbusVal_${cleanModId}` }, indent + "  ", lines, nextVisited);
  }
  lines.push(`${indent}}`);
  for (const edge of statusEdges) {
    routeFromEdge(
      graph,
      edge,
      { kind: "string", expr: `modbusStatus_${cleanModId}`, stringExpr: `modbusStatus_${cleanModId}` },
      indent,
      lines,
      nextVisited
    );
  }
}

export function routeFromEdge(
  graph: FlowGraph,
  edge: FlowEdge,
  signal: SignalValue,
  indent: string,
  lines: string[],
  visited: Set<string> = new Set()
): void {
  if (visited.has(edge.target)) return;
  const node = graph.nodes.find((n) => n.id === edge.target);
  if (!node) return;

  const branchVisited = new Set(visited);
  branchVisited.add(node.id);

  const inner = indent + "  ";
  lines.push(`${indent}{`);

  switch (node.type) {
    case "adc_in": {
      lines.push(`${inner}if (${asBoolExpr(signal)}) {`);
      emitAdcPipeline(graph, node, inner + "  ", lines, branchVisited);
      lines.push(`${inner}}`);
      break;
    }
    case "signal_filter": {
      const cleanId = sanitizeFilterId(node.id);
      const outVar = `fltVal_${cleanId}`;
      lines.push(`${inner}float ${outVar} = updateFilter_${cleanId}(${asFloatExpr(signal)});`);
      const before = lines.length;
      routeDownstreamSignal(graph, node.id, { kind: "float", expr: outVar }, inner, lines, branchVisited);
      if (lines.length === before) lines.push(`${inner}(void)${outVar};`);
      break;
    }
    case "rate_limiter": {
      const cleanId = sanitizeRateId(node.id);
      const mode = (node.data.mode ?? "rate").toLowerCase();
      if (mode === "hysteresis") {
        const outVar = `hystVal_${cleanId}`;
        lines.push(`${inner}float ${outVar} = 0.0f;`, `${inner}updateHysteresis_${cleanId}(${asFloatExpr(signal)}, &${outVar});`);
        const before = lines.length;
        routeDownstreamSignal(graph, node.id, { kind: "float", expr: outVar }, inner, lines, branchVisited);
        if (lines.length === before) lines.push(`${inner}(void)${outVar};`);
      } else {
        lines.push(`${inner}if (checkRateLimit_${cleanId}(now)) {`);
        routeDownstreamSignal(graph, node.id, signal, inner + "  ", lines, branchVisited);
        lines.push(`${inner}}`);
      }
      break;
    }
    case "math_map": {
      const { lines: mLines, outVar } = generateMathMapSnippet(
        node.id,
        asFloatExpr(signal),
        node.data.inMin ?? 0,
        node.data.inMax ?? 100,
        node.data.outMin ?? 0,
        node.data.outMax ?? 255,
        node.data.clamp ?? true,
        inner
      );
      lines.push(...mLines);
      routeDownstreamSignal(graph, node.id, { kind: "float", expr: outVar }, inner, lines, branchVisited);
      break;
    }
    case "threshold": {
      const { lines: thLines, condVar } = generateThresholdSnippet(
        node.id,
        asFloatExpr(signal),
        node.data.operator ?? ">",
        node.data.threshold ?? 50,
        inner
      );
      lines.push(...thLines);
      routeDownstreamSignal(graph, node.id, { kind: "bool", expr: condVar }, inner, lines, branchVisited);
      break;
    }
    case "custom_code": {
      const fnName = getCustomTransformFuncName(node.id);
      const outVar = `customOut_${sanitizeId(node.id)}`;
      const strArg = signal.kind === "string" ? signal.expr : signal.stringExpr ?? '""';
      const fltArg = signal.kind === "string" ? "0.0f" : asFloatExpr(signal);
      lines.push(`${inner}float ${outVar} = (float)${fnName}(${strArg}, ${fltArg});`);
      const before = lines.length;
      routeDownstreamSignal(graph, node.id, { kind: "float", expr: outVar }, inner, lines, branchVisited);
      if (lines.length === before) lines.push(`${inner}(void)${outVar};`);
      break;
    }
    case "json_extract": {
      const srcStr = signal.kind === "string" ? signal.expr : signal.stringExpr ?? '""';
      const { lines: jLines, floatVar } = generateJsonExtractSnippet(
        node.id,
        node.data.jsonKey || "value",
        srcStr,
        inner
      );
      lines.push(...jLines);
      routeDownstreamSignal(graph, node.id, { kind: "float", expr: floatVar }, inner + "  ", lines, branchVisited);
      lines.push(`${inner}}`);
      break;
    }
    case "latch": {
      const cleanId = sanitizeLogicId(node.id);
      const boolExpr = asBoolExpr(signal);
      lines.push(
        edge.targetHandle === "reset"
          ? `${inner}if (${boolExpr}) { resetLatch_${cleanId}(); }`
          : `${inner}if (${boolExpr}) { setLatch_${cleanId}(); }`,
        `${inner}bool latchOut_${cleanId} = readLatch_${cleanId}();`
      );
      const before = lines.length;
      routeDownstreamSignal(graph, node.id, { kind: "bool", expr: `latchOut_${cleanId}` }, inner, lines, branchVisited);
      if (lines.length === before) lines.push(`${inner}(void)latchOut_${cleanId};`);
      break;
    }
    case "counter": {
      const cleanId = sanitizeLogicId(node.id);
      if (edge.targetHandle === "reset") {
        lines.push(`${inner}if (${asBoolExpr(signal)}) {`, `${inner}  resetCounter_${cleanId}();`);
        routeDownstreamSignal(graph, node.id, { kind: "float", expr: `(float)counterVal_${cleanId}` }, inner + "  ", lines, branchVisited, "count");
        lines.push(`${inner}}`);
      } else {
        const overflowEdges = graph.edges.filter((e) => e.source === node.id && e.sourceHandle === "overflow");
        lines.push(
          `${inner}if (${asBoolExpr(signal)}) {`,
          `${inner}  bool ovf_${cleanId} = false;`,
          `${inner}  if (stepCounter_${cleanId}(&ovf_${cleanId})) {`
        );
        routeDownstreamSignal(graph, node.id, { kind: "float", expr: `(float)counterVal_${cleanId}` }, inner + "    ", lines, branchVisited, "count");
        lines.push(`${inner}  }`);
        if (overflowEdges.length > 0) {
          lines.push(`${inner}  if (ovf_${cleanId}) {`);
          for (const ovfEdge of overflowEdges) {
            routeFromEdge(graph, ovfEdge, { kind: "bool", expr: "true" }, inner + "    ", lines, branchVisited);
          }
          lines.push(`${inner}  }`);
        } else {
          lines.push(`${inner}  (void)ovf_${cleanId};`);
        }
        lines.push(`${inner}}`);
      }
      break;
    }
    case "string_format": {
      const cleanId = sanitizeFormatId(node.id);
      const inputCount = Math.max(1, Math.min(4, node.data.inputCount ?? 2));
      const slotMatch = edge.targetHandle?.match(/^slot_(\d+)$/);
      const rawSlot = slotMatch ? parseInt(slotMatch[1], 10) : 0;
      const slotIdx = Math.max(0, Math.min(inputCount - 1, rawSlot));
      const slotArgs = Array.from({ length: inputCount }, (_, idx) => `fmtSlots_${cleanId}[${idx}]`);
      const payloadVar = `fmtPayload_${cleanId}`;
      lines.push(
        `${inner}fmtSlots_${cleanId}[${slotIdx}] = ${asFloatExpr(signal)};`,
        `${inner}char ${payloadVar}[256];`,
        `${inner}formatString_${cleanId}(${payloadVar}, sizeof(${payloadVar}), ${slotArgs.join(", ")});`
      );
      routeDownstreamSignal(
        graph,
        node.id,
        { kind: "string", expr: payloadVar, stringExpr: payloadVar, nonNull: true },
        inner,
        lines,
        branchVisited
      );
      break;
    }
    default:
      emitSignalTarget(edge, node, signal, inner, lines, graph);
      break;
  }

  lines.push(`${indent}}`);
}
