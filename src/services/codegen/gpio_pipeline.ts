import type { FlowGraph, FlowNode } from "../../types/graph";
import { escapeCString } from "./utils";
import { getMqttPubFuncName } from "./mqtt_ingress";
import { sanitizeMqttTlsId } from "./mqtt_tls";
import { sanitizeLogicId } from "./logic_nodes";
import { routeDownstreamSignal, routeFromEdge } from "./signal_router";
import {
  collectMultiGpioMqttDestinations,
  emitGpioBatchFlushBlocks,
  emitGpioBatchHelperFunction,
} from "./gpio_mqtt_batch";

export interface GpioPipelineSection {
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
  requiredMqttBufferSize: number;
}

export function sanitizeGpioId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function getGpioPinConst(nodeId: string): string {
  return `PIN_${nodeId.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
}

export function generateGpioPipelineSection(graph: FlowGraph): GpioPipelineSection {
  const gpioInNodes = graph.nodes.filter((n) => n.type === "gpio_in");
  const debounceNodes = graph.nodes.filter((n) => n.type === "debounce");

  if (gpioInNodes.length === 0 && debounceNodes.length === 0) {
    return { globals: [], setup: [], functions: [], loop: [], requiredMqttBufferSize: 512 };
  }

  const globals: string[] = ["// --- Digital Input & Debounce Pipeline State ---"];
  const setup: string[] = [];
  const functions: string[] = [];
  const loop: string[] = ["  // --- Digital Input Sampling & Debounce Pipelines ---"];
  const batchMap = collectMultiGpioMqttDestinations(graph);
  if (batchMap.size > 0) {
    for (const batch of batchMap.values()) {
      globals.push(`bool ${batch.pendingVar} = false;`);
    }
    functions.push(...emitGpioBatchHelperFunction());
  }

  // 1. Debounce state machines
  for (const deb of debounceNodes) {
    const debId = sanitizeGpioId(deb.id);
    const debounceMs = Math.max(1, deb.data.debounceMs ?? 50);
    globals.push(
      `bool debLastRaw_${debId} = false;`,
      `bool debStable_${debId} = false;`,
      `bool debInit_${debId} = false;`,
      `unsigned long debLastChange_${debId} = 0;`
    );
    functions.push(
      `bool updateDebounce_${debId}(bool rawState, unsigned long now, bool* changedOut) {`,
      `  if (changedOut) *changedOut = false;`,
      `  if (!debInit_${debId}) {`,
      `    debLastRaw_${debId} = rawState;`,
      `    debStable_${debId} = rawState;`,
      `    debLastChange_${debId} = now;`,
      `    debInit_${debId} = true;`,
      `    if (changedOut) *changedOut = true;`,
      `    return debStable_${debId};`,
      `  }`,
      `  if (rawState != debLastRaw_${debId}) {`,
      `    debLastRaw_${debId} = rawState;`,
      `    debLastChange_${debId} = now;`,
      `  }`,
      `  if ((now - debLastChange_${debId}) >= ${debounceMs}UL && rawState != debStable_${debId}) {`,
      `    debStable_${debId} = rawState;`,
      `    if (changedOut) *changedOut = true;`,
      `  }`,
      `  return debStable_${debId};`,
      `}\n`
    );
  }

  const emittedMqttPending = new Set<string>();
  const registerMqttPending = (
    srcKey: string,
    dstNode: FlowNode,
    pinConst: string
  ): { pendingVar: string; stateVar: string; flushLines: string[] } => {
    const dstId = sanitizeGpioId(dstNode.id);
    const key = `${srcKey}_${dstId}`;
    const pendingVar = `mqttPending_${key}`;
    const stateVar = `mqttPayloadState_${key}`;

    if (!emittedMqttPending.has(key)) {
      emittedMqttPending.add(key);
      globals.push(`bool ${pendingVar} = false;`, `bool ${stateVar} = false;`);
    }

    const flushLines: string[] = [];
    if (dstNode.type === "mqtt_pub") {
      flushLines.push(
        `  if (${pendingVar} && mqttClient.connected()) {`,
        `    char diPayload[96];`,
        `    snprintf(diPayload, sizeof(diPayload), "{\\"pin\\":%d,\\"state\\":%s,\\"value\\":%d}", ${pinConst}, ${stateVar} ? "true" : "false", ${stateVar} ? 1 : 0);`,
        `    if (${getMqttPubFuncName(dstNode.id)}(diPayload)) {`,
        `      ${pendingVar} = false;`,
        `    }`,
        `  }`
      );
    } else if (dstNode.type === "mqtt_tls") {
      const tlsId = sanitizeMqttTlsId(dstNode.id);
      flushLines.push(
        `  if (${pendingVar} && mqttTlsClient_${tlsId}.connected()) {`,
        `    char diPayload[96];`,
        `    snprintf(diPayload, sizeof(diPayload), "{\\"pin\\":%d,\\"state\\":%s,\\"value\\":%d}", ${pinConst}, ${stateVar} ? "true" : "false", ${stateVar} ? 1 : 0);`,
        `    publishMqttTls_${tlsId}(diPayload);`,
        `    ${pendingVar} = false;`,
        `  }`
      );
    }
    return { pendingVar, stateVar, flushLines };
  };

  // 2. Digital Input reads & edge propagation
  for (const di of gpioInNodes) {
    const diId = sanitizeGpioId(di.id);
    const pinConst = getGpioPinConst(di.id);
    const outEdges = graph.edges.filter((e) => e.source === di.id);

    globals.push(`bool gpioState_${diId} = false;`, `bool gpioInit_${diId} = false;`);
    loop.push(
      `  bool raw_${diId} = (digitalRead(${pinConst}) == HIGH);`,
      `  bool gpioChanged_${diId} = (!gpioInit_${diId} || raw_${diId} != gpioState_${diId});`,
      `  gpioState_${diId} = raw_${diId};`,
      `  gpioInit_${diId} = true;`
    );

    if (outEdges.length === 0) {
      loop.push(
        `  if (gpioChanged_${diId}) {`,
        `    Serial.printf("[GPIO] Input '%s' (Pin %d) -> %s\\n", "${escapeCString(di.id)}", ${pinConst}, raw_${diId} ? "HIGH" : "LOW");`,
        `  }`
      );
      continue;
    }

    let usedGpioChanged = false;
    const directChangedBody: string[] = [];
    const directFlushBlocks: string[] = [];

    for (const edge of outEdges) {
      const target = graph.nodes.find((n) => n.id === edge.target);
      if (!target) continue;

      if (target.type === "debounce") {
        const debId = sanitizeGpioId(target.id);
        const debEdges = graph.edges.filter((e) => e.source === target.id);
        loop.push(
          `  {`,
          `    bool debChanged_${debId} = false;`,
          `    bool debVal_${debId} = updateDebounce_${debId}(raw_${diId}, now, &debChanged_${debId});`,
          `    (void)debVal_${debId};`
        );

        const debChangedBody: string[] = [];
        const debFlushBlocks: string[] = [];

        for (const debEdge of debEdges) {
          const dst = graph.nodes.find((n) => n.id === debEdge.target);
          if (!dst || dst.type === "logic_gate") continue;

          const batchDest = batchMap.get(dst.id);
          if (batchDest && !(dst.type === "mqtt_tls" && debEdge.targetHandle === "trigger")) {
            debChangedBody.push(`      ${batchDest.pendingVar} = true;`);
          } else if (dst.type === "gpio_out") {
            const outPin = getGpioPinConst(dst.id);
            debChangedBody.push(
              `      digitalWrite(${outPin}, debVal_${debId} ? HIGH : LOW);`,
              `      Serial.printf("[GPIO] '%s' (Pin %d) -> %s\\n", "${escapeCString(dst.id)}", ${outPin}, debVal_${debId} ? "HIGH" : "LOW");`
            );
          } else if (
            dst.type === "mqtt_pub" ||
            (dst.type === "mqtt_tls" &&
              debEdge.targetHandle !== "trigger" &&
              !graph.edges.some((e) => e.target === dst.id && e.targetHandle === "trigger"))
          ) {
            const { pendingVar, stateVar, flushLines } = registerMqttPending(debId, dst, pinConst);
            debChangedBody.push(`      ${pendingVar} = true;`, `      ${stateVar} = debVal_${debId};`);
            debFlushBlocks.push(...flushLines);
          } else {
            routeFromEdge(
              graph,
              debEdge,
              { kind: "bool", expr: `debVal_${debId}` },
              "      ",
              debChangedBody,
              new Set([di.id, target.id])
            );
          }
        }

        if (debChangedBody.length > 0) {
          loop.push(`    if (debChanged_${debId}) {`, ...debChangedBody, `    }`);
        } else {
          loop.push(`    (void)debChanged_${debId};`, `    (void)debVal_${debId};`);
        }
        loop.push(...debFlushBlocks, `  }`);
      } else if (
        batchMap.has(target.id) &&
        !(target.type === "mqtt_tls" && edge.targetHandle === "trigger")
      ) {
        usedGpioChanged = true;
        directChangedBody.push(`    ${batchMap.get(target.id)!.pendingVar} = true;`);
      } else if (
        target.type === "mqtt_pub" ||
        (target.type === "mqtt_tls" &&
          edge.targetHandle !== "trigger" &&
          !graph.edges.some((e) => e.target === target.id && e.targetHandle === "trigger"))
      ) {
        usedGpioChanged = true;
        const { pendingVar, stateVar, flushLines } = registerMqttPending(diId, target, pinConst);
        directChangedBody.push(`    ${pendingVar} = true;`, `    ${stateVar} = raw_${diId};`);
        directFlushBlocks.push(...flushLines);
      } else if (target.type !== "logic_gate") {
        usedGpioChanged = true;
        routeFromEdge(
          graph,
          edge,
          { kind: "bool", expr: `raw_${diId}` },
          "    ",
          directChangedBody,
          new Set([di.id])
        );
      }
    }

    if (usedGpioChanged && directChangedBody.length > 0) {
      loop.push(`  if (gpioChanged_${diId}) {`, ...directChangedBody, `  }`, ...directFlushBlocks);
    } else {
      loop.push(`  (void)gpioChanged_${diId};`);
    }
  }

  // 2b. Combined multi-GPIO MQTT batch flush (after all GPIO & debounce reads complete)
  const batchFlush = emitGpioBatchFlushBlocks(batchMap);
  if (batchFlush.lines.length > 0) {
    loop.push(...batchFlush.lines);
  }

  // 3. Evaluate logic_gate nodes fed by gpio_in / debounce / upstream logic_gate
  const gateNodes = graph.nodes.filter((n) => n.type === "logic_gate");
  for (const gate of gateNodes) {
    const incoming = graph.edges.filter((e) => e.target === gate.id);
    const hasGpioSource = incoming.some((e) => {
      const src = graph.nodes.find((n) => n.id === e.source);
      return src && ["gpio_in", "debounce", "logic_gate"].includes(src.type);
    });
    if (!hasGpioSource) continue;

    const gateId = sanitizeLogicId(gate.id);
    const count = Math.min(Math.max(gate.data.inputCount ?? 2, 2), 4);
    const args: string[] = [];

    for (let i = 0; i < count; i++) {
      const edge = incoming.find((e) => e.targetHandle === `in_${i}`) ?? incoming[i];
      const src = edge ? graph.nodes.find((n) => n.id === edge.source) : undefined;
      if (src?.type === "debounce") args.push(`debStable_${sanitizeGpioId(src.id)}`);
      else if (src?.type === "gpio_in") args.push(`gpioState_${sanitizeGpioId(src.id)}`);
      else if (src?.type === "logic_gate") args.push(`gateOut_${sanitizeLogicId(src.id)}`);
      else args.push("false");
    }

    globals.push(`bool gatePrev_${gateId} = false;`, `bool gateInit_${gateId} = false;`);
    loop.push(
      `  bool gateVal_${gateId} = evalGate_${gateId}(${args.join(", ")});`,
      `  if (!gateInit_${gateId} || gateVal_${gateId} != gatePrev_${gateId}) {`,
      `    gatePrev_${gateId} = gateVal_${gateId};`,
      `    gateInit_${gateId} = true;`
    );
    routeDownstreamSignal(
      graph,
      gate.id,
      { kind: "bool", expr: `gateVal_${gateId}` },
      "    ",
      loop,
      new Set([gate.id])
    );
    loop.push(`  }`);
  }

  globals.push("");
  return { globals, setup, functions, loop, requiredMqttBufferSize: batchFlush.requiredMqttBufferSize };
}
