import type { FlowEdge, FlowGraph, FlowNode } from "../../types/graph";
import { getTargetProfile } from "./target_profile";
import { escapeCString } from "./utils";
import { getCustomTransformFuncName } from "./custom_code";
import { getPwmPinConst, getPwmWriteFuncName } from "./pwm_egress";
import {
  sanitizeId,
  generateJsonExtractSnippet,
  generateMathMapSnippet,
  generateThresholdSnippet,
} from "./data_logic";
import { routeFromEdge, type SignalValue } from "./signal_router";

function emitActuatorForEdge(
  graph: FlowGraph,
  edge: FlowEdge,
  actNode: FlowNode,
  numericVar: string,
  boolVar: string | null,
  indent: string,
  lines: string[],
  stringExpr?: string
): void {
  if (actNode.type === "pwm_out") {
    const writeFn = getPwmWriteFuncName(actNode.id);
    const pin = getPwmPinConst(actNode.id);
    lines.push(`${indent}${writeFn}((uint32_t)${numericVar});`);
    lines.push(
      `${indent}Serial.printf("[PIPELINE] PWM '%s' (Pin %d) duty set to: %.1f\\n", "${escapeCString(actNode.id)}", ${pin}, ${numericVar});`
    );
  } else if (actNode.type === "gpio_out") {
    const pinVar = `PIN_${actNode.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
    const cond = boolVar ? boolVar : `${numericVar} > 0.0f`;
    lines.push(`${indent}digitalWrite(${pinVar}, (${cond}) ? HIGH : LOW);`);
    lines.push(
      `${indent}Serial.printf("[PIPELINE] GPIO Out '%s' (Pin %d) set to: %d\\n", "${escapeCString(actNode.id)}", ${pinVar}, (${cond}) ? 1 : 0);`
    );
  } else {
    const sig: SignalValue =
      edge.sourceHandle === "raw_str" && stringExpr
        ? { kind: "string", expr: stringExpr, stringExpr }
        : boolVar
          ? { kind: "bool", expr: boolVar, stringExpr }
          : { kind: "float", expr: numericVar, stringExpr };
    routeFromEdge(graph, edge, sig, indent, lines, new Set([edge.source]));
  }
}

function emitActuatorCommands(
  graph: FlowGraph,
  sourceNodeId: string,
  numericVar: string,
  boolVar: string | null,
  indent: string
): string[] {
  const lines: string[] = [];
  const edges = graph.edges.filter((e) => e.source === sourceNodeId);

  for (const edge of edges) {
    const actNode = graph.nodes.find((n) => n.id === edge.target);
    if (!actNode) continue;
    emitActuatorForEdge(graph, edge, actNode, numericVar, boolVar, indent, lines);
  }

  return lines;
}

export function generatePipelineRouter(
  graph: FlowGraph,
  obfuscate: boolean
): {
  hasCallback: boolean;
  callbackFunction: string[];
} {
  const subNodes = graph.nodes.filter((n) => n.type === "mqtt_sub");
  if (subNodes.length === 0) {
    return { hasCallback: false, callbackFunction: [] };
  }

  const lines: string[] = [
    "// --- Real-Time PubSubClient Callback & Pipeline Router ---",
    "void onMqttMessage(char* topic, byte* payload, unsigned int length) {",
    "  unsigned long now = millis();",
    "  (void)now;",
    "  char msgBuf[256];",
    "  unsigned int len = min(length, (unsigned int)(sizeof(msgBuf) - 1));",
    "  memcpy(msgBuf, payload, len);",
    "  msgBuf[len] = '\\0';",
    '  Serial.printf("[MQTT RX] %s -> %s\\n", topic, msgBuf);',
    "",
  ];

  const defaultSubTopic = `${getTargetProfile(graph.targetId).id}/commands`;
  subNodes.forEach((subNode, idx) => {
    const rawTopic = subNode.data.topic || defaultSubTopic;
    const outEdges = graph.edges.filter((e) => e.source === subNode.id);

    lines.push(`  // Ingress Subscriber Pipeline for: ${subNode.id} ('${rawTopic}')`);
    if (obfuscate) {
      const obfVar = `OBF_SUB_TOPIC_${idx}`;
      lines.push(`  if (strcmp(topic, deobfuscateSecret(${obfVar}, sizeof(${obfVar}), MASK_KEY).c_str()) == 0) {`);
    } else {
      lines.push(`  if (strcmp(topic, "${escapeCString(rawTopic)}") == 0) {`);
    }

    if (outEdges.length === 0) {
      lines.push('    Serial.println("[PIPELINE] No downstream targets connected.");');
    } else {
      const subSafeId = sanitizeId(subNode.id);
      const mqttStateVar = `mqttState_${subSafeId}`;
      const hasDirectGpioOut = outEdges.some(
        (e) =>
          e.sourceHandle !== "trigger" &&
          graph.nodes.find((n) => n.id === e.target)?.type === "gpio_out"
      );
      if (hasDirectGpioOut) {
        lines.push(
          `    const bool ${mqttStateVar} = (strcmp(msgBuf, "1") == 0 || strcasecmp(msgBuf, "true") == 0 || strcasecmp(msgBuf, "on") == 0 || strcasecmp(msgBuf, "high") == 0 || atoi(msgBuf) > 0);`
        );
      }

      for (const edge of outEdges) {
        const targetNode = graph.nodes.find((n) => n.id === edge.target);
        if (!targetNode) continue;

        if (edge.sourceHandle === "trigger") {
          routeFromEdge(
            graph,
            edge,
            { kind: "bool", expr: "true", stringExpr: "msgBuf" },
            "    ",
            lines,
            new Set([subNode.id])
          );
          continue;
        }

        if (targetNode.type === "json_extract") {
          lines.push("    {");
          const jsonKey = targetNode.data.jsonKey || "speed";
          const { lines: jLines, floatVar, stringVar } = generateJsonExtractSnippet(
            targetNode.id,
            jsonKey,
            "msgBuf",
            "      "
          );
          lines.push(...jLines);

          const jsonDownstream = graph.edges.filter((e) => e.source === targetNode.id);
          for (const jdEdge of jsonDownstream) {
            const nextNode = graph.nodes.find((n) => n.id === jdEdge.target);
            if (!nextNode) continue;

            if (nextNode.type === "math_map") {
              const inMin = nextNode.data.inMin ?? 0;
              const inMax = nextNode.data.inMax ?? 100;
              const outMin = nextNode.data.outMin ?? 0;
              const outMax = nextNode.data.outMax ?? 255;
              const clamp = nextNode.data.clamp ?? true;
              const { lines: mLines, outVar } = generateMathMapSnippet(nextNode.id, floatVar, inMin, inMax, outMin, outMax, clamp, "        ");
              lines.push("        {", ...mLines, ...emitActuatorCommands(graph, nextNode.id, outVar, null, "        "), "        }");
            } else if (nextNode.type === "threshold") {
              const { lines: thLines, condVar } = generateThresholdSnippet(
                nextNode.id,
                floatVar,
                nextNode.data.operator ?? ">",
                nextNode.data.threshold ?? 50,
                "        "
              );
              lines.push("        {", ...thLines, ...emitActuatorCommands(graph, nextNode.id, "0.0f", condVar, "        "), "        }");
            } else if (nextNode.type === "custom_code") {
              const fnName = getCustomTransformFuncName(nextNode.id);
              const customVar = `outVal_${sanitizeId(nextNode.id)}`;
              lines.push(
                "        {",
                `          float ${customVar} = (float)${fnName}(${stringVar}, ${floatVar});`,
                `          (void)${customVar};`,
                ...emitActuatorCommands(graph, nextNode.id, customVar, null, "          "),
                "        }"
              );
            } else {
              emitActuatorForEdge(graph, jdEdge, nextNode, floatVar, null, "        ", lines, stringVar);
            }
          }
          lines.push("      }", "    }");
        } else if (targetNode.type === "custom_code") {
          const fnName = getCustomTransformFuncName(targetNode.id);
          const varName = `outVal_${sanitizeId(targetNode.id)}`;
          lines.push(
            "    {",
            `      float ${varName} = (float)${fnName}(msgBuf, 0.0f);`,
            `      Serial.printf("[PIPELINE] Custom Logic '%s' evaluated -> %.2f\\n", "${escapeCString(targetNode.id)}", ${varName});`,
            ...emitActuatorCommands(graph, targetNode.id, varName, null, "      "),
            "    }"
          );
        } else if (targetNode.type === "math_map") {
          const inMin = targetNode.data.inMin ?? 0;
          const inMax = targetNode.data.inMax ?? 100;
          const outMin = targetNode.data.outMin ?? 0;
          const outMax = targetNode.data.outMax ?? 255;
          const clamp = targetNode.data.clamp ?? true;
          const { lines: mLines, outVar } = generateMathMapSnippet(targetNode.id, "atof(msgBuf)", inMin, inMax, outMin, outMax, clamp, "      ");
          lines.push("    {", ...mLines, ...emitActuatorCommands(graph, targetNode.id, outVar, null, "      "), "    }");
        } else if (targetNode.type === "threshold") {
          const { lines: thLines, condVar } = generateThresholdSnippet(
            targetNode.id,
            "atof(msgBuf)",
            targetNode.data.operator ?? ">",
            targetNode.data.threshold ?? 50,
            "      "
          );
          lines.push("    {", ...thLines, ...emitActuatorCommands(graph, targetNode.id, "0.0f", condVar, "      "), "    }");
        } else if (targetNode.type === "pwm_out") {
          const writeFn = getPwmWriteFuncName(targetNode.id);
          const pin = getPwmPinConst(targetNode.id);
          const pwmVar = `val_${sanitizeId(targetNode.id)}`;
          lines.push(
            "    {",
            `      float ${pwmVar} = atof(msgBuf);`,
            `      ${writeFn}((uint32_t)${pwmVar});`,
            `      Serial.printf("[PIPELINE] PWM Actuator '%s' (Pin %d) duty set to: %.1f\\n", "${escapeCString(targetNode.id)}", ${pin}, ${pwmVar});`,
            "    }"
          );
        } else if (targetNode.type === "gpio_out") {
          const pinVar = `PIN_${targetNode.id.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`;
          lines.push(`    digitalWrite(${pinVar}, ${mqttStateVar} ? HIGH : LOW);`);
          lines.push(`    Serial.printf("[PIPELINE] GPIO Out '%s' (Pin %d) set to: %s\\n", "${escapeCString(targetNode.id)}", ${pinVar}, ${mqttStateVar} ? "HIGH" : "LOW");`);
        } else {
          routeFromEdge(
            graph,
            edge,
            { kind: "string", expr: "msgBuf", stringExpr: "msgBuf" },
            "    ",
            lines,
            new Set([subNode.id])
          );
        }
      }
    }

    lines.push("  }");
  });

  lines.push("}");
  lines.push("");

  return { hasCallback: true, callbackFunction: lines };
}
