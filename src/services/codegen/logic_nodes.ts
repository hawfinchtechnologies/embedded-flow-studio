import type { FlowNode } from "../../types/graph";

export interface LogicNodesSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
}

export function sanitizeLogicId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateLogicNodesSection(nodes: FlowNode[]): LogicNodesSection {
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];

  const gateNodes = nodes.filter((n) => n.type === "logic_gate");
  const latchNodes = nodes.filter((n) => n.type === "latch");
  const counterNodes = nodes.filter((n) => n.type === "counter");

  if (gateNodes.length === 0 && latchNodes.length === 0 && counterNodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [] };
  }

  // --- Logic Gates ---
  gateNodes.forEach((n) => {
    const cleanId = sanitizeLogicId(n.id);
    const gate = (n.data.gateType || "AND").toUpperCase();
    const count = Math.min(Math.max(n.data.inputCount ?? 2, 2), 4);
    const inParams = Array.from({ length: count }, (_, i) => `bool in${i}`).join(", ");

    let expr = "";
    if (gate === "AND") {
      expr = Array.from({ length: count }, (_, i) => `in${i}`).join(" && ");
    } else if (gate === "OR") {
      expr = Array.from({ length: count }, (_, i) => `in${i}`).join(" || ");
    } else if (gate === "NAND") {
      expr = `!(${Array.from({ length: count }, (_, i) => `in${i}`).join(" && ")})`;
    } else if (gate === "NOR") {
      expr = `!(${Array.from({ length: count }, (_, i) => `in${i}`).join(" || ")})`;
    } else if (gate === "XOR") {
      expr = Array.from({ length: count }, (_, i) => `in${i}`).join(" ^ ");
    } else {
      expr = Array.from({ length: count }, (_, i) => `in${i}`).join(" && ");
    }

    globals.push(
      `// --- Logic Gate: ${cleanId} (${count}-Input ${gate}) ---`,
      `bool gateOut_${cleanId} = false;`
    );

    functions.push(
      `bool evalGate_${cleanId}(${inParams}) {`,
      `  gateOut_${cleanId} = (${expr});`,
      `  return gateOut_${cleanId};`,
      `}\n`
    );
  });

  // --- SR Latches ---
  latchNodes.forEach((n) => {
    const cleanId = sanitizeLogicId(n.id);
    const init = Boolean(n.data.initialState);
    const autoReset = n.data.autoResetMs ?? 0;
    const invert = Boolean(n.data.invertOutput);

    globals.push(
      `// --- SR Latch / Monostable: ${cleanId} ---`,
      `bool latchState_${cleanId} = ${init};`,
      `unsigned long latchSetTime_${cleanId} = 0;`
    );

    functions.push(
      `void setLatch_${cleanId}() {`,
      `  latchState_${cleanId} = true;`,
      `  latchSetTime_${cleanId} = millis();`,
      `}`,
      ``,
      `void resetLatch_${cleanId}() {`,
      `  latchState_${cleanId} = false;`,
      `}`,
      ``,
      `bool readLatch_${cleanId}() {`,
      `  return latchState_${cleanId} ^ ${invert};`,
      `}`,
      ``,
      `void updateLatch_${cleanId}(unsigned long now) {`,
      autoReset > 0
        ? `  if (latchState_${cleanId} && (now - latchSetTime_${cleanId} >= ${autoReset})) { latchState_${cleanId} = false; }`
        : `  (void)now; // No auto-reset configured`,
      `}\n`
    );
  });

  // --- Counters ---
  counterNodes.forEach((n) => {
    const cleanId = sanitizeLogicId(n.id);
    const max = n.data.maxCount ?? 100;
    const step = n.data.stepValue ?? 1;
    const resetOver = n.data.resetOnOverflow ?? true;
    const every = n.data.outputOnEvery ?? 1;

    globals.push(
      `// --- Pulse Counter: ${cleanId} ---`,
      `uint32_t counterVal_${cleanId} = 0;`,
      `uint32_t counterPulseIdx_${cleanId} = 0;`
    );

    functions.push(
      `void resetCounter_${cleanId}() {`,
      `  counterVal_${cleanId} = 0;`,
      `  counterPulseIdx_${cleanId} = 0;`,
      `}`,
      ``,
      `bool stepCounter_${cleanId}(bool* overflowOut) {`,
      `  counterPulseIdx_${cleanId}++;`,
      `  counterVal_${cleanId} += ${step};`,
      `  bool overflow = false;`,
      `  if (counterVal_${cleanId} >= ${max}) {`,
      `    overflow = true;`,
      resetOver ? `    counterVal_${cleanId} = 0;` : `    counterVal_${cleanId} = ${max};`,
      `  }`,
      `  if (overflowOut) *overflowOut = overflow;`,
      `  return (counterPulseIdx_${cleanId} % ${every} == 0);`,
      `}\n`
    );
  });

  return {
    headers: [],
    globals,
    setup,
    functions,
  };
}
