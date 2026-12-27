import type { FlowGraph } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { generateI2cSensorSection, sanitizeI2cId } from "./i2c_sensor";
import { generateOledDisplaySection, sanitizeOledId } from "./oled_display";
import { generateUartSection, sanitizeUartId } from "./uart";
import { generateBleSection, sanitizeBleId } from "./ble";
import { generateLogicNodesSection, sanitizeLogicId } from "./logic_nodes";
import { routeDownstreamSignal, routeI2cDownstream } from "./signal_router";

export interface ProtocolSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export function generateProtocolSection(
  graph: FlowGraph,
  triggeredI2cIds: Set<string> = new Set(),
  profileInput?: TargetProfile
): ProtocolSection {
  const profile = profileInput ?? getTargetProfile(graph.targetId);
  const i2cNodes = graph.nodes.filter((n) => n.type === "i2c_sensor");
  const oledNodes = graph.nodes.filter((n) => n.type === "oled_display");
  const uartNodes = graph.nodes.filter((n) => n.type === "uart_node");
  const bleNodes = profile.hasBle ? graph.nodes.filter((n) => n.type === "ble_notify") : [];
  const logicNodes = graph.nodes.filter((n) =>
    ["logic_gate", "latch", "counter"].includes(n.type)
  );

  const i2cSec = generateI2cSensorSection(i2cNodes, triggeredI2cIds);
  const oledSec = generateOledDisplaySection(oledNodes);
  const uartSec = generateUartSection(uartNodes, profile);
  const bleSec = generateBleSection(bleNodes, profile);
  const logicSec = generateLogicNodesSection(logicNodes);

  const headerSet = new Set<string>([
    ...i2cSec.headers,
    ...oledSec.headers,
    ...uartSec.headers,
    ...bleSec.headers,
    ...logicSec.headers,
  ]);

  const setup: string[] = [];

  // Initialize shared I2C bus if any I2C peripherals exist
  if (i2cNodes.length > 0 || oledNodes.length > 0) {
    const sda = i2cNodes[0]?.data.i2cSda ?? oledNodes[0]?.data.i2cSda ?? profile.defaultPins.i2cSda;
    const scl = i2cNodes[0]?.data.i2cScl ?? oledNodes[0]?.data.i2cScl ?? profile.defaultPins.i2cScl;
    if (profile.runtimeEngine === "generic_arduino") {
      setup.push(
        `  // Initialize Hardware I2C Wire Bus (SDA=${sda}, SCL=${scl})`,
        `#if defined(ARDUINO_ARCH_RP2040) || defined(ARDUINO_ARCH_STM32)`,
        `  Wire.setSDA(${sda});`,
        `  Wire.setSCL(${scl});`,
        `#endif`,
        `  Wire.begin();`
      );
    } else {
      setup.push(
        `  // Initialize Hardware I2C Wire Bus (SDA=${sda}, SCL=${scl})`,
        `  Wire.begin(${sda}, ${scl});`
      );
    }
  }

  setup.push(
    ...i2cSec.setup,
    ...oledSec.setup,
    ...uartSec.setup,
    ...bleSec.setup,
    ...logicSec.setup
  );

  const loop: string[] = [];

  // 1. Process autonomous I2C Sensors (skipping timer-triggered sensors)
  for (const sensor of i2cNodes) {
    if (triggeredI2cIds.has(sensor.id)) continue;
    const cleanSensorId = sanitizeI2cId(sensor.id);
    const pollInterval = sensor.data.pollIntervalMs ?? 1000;

    loop.push(
      `  if (now - lastI2cPoll_${cleanSensorId} >= ${pollInterval}) {`,
      `    lastI2cPoll_${cleanSensorId} = now;`,
      `    if (pollI2cSensor_${cleanSensorId}()) {`
    );
    routeI2cDownstream(graph, sensor, "      ", loop);
    loop.push(`    }`, `  }\n`);
  }

  // 2. Process UART RX polling (skip TX-only nodes)
  for (const uart of uartNodes) {
    if (String(uart.data.uartMode ?? "rxtx").toLowerCase() === "tx") continue;
    const cleanUartId = sanitizeUartId(uart.id);
    loop.push(
      `  if (pollUartRx_${cleanUartId}()) {`,
      `    Serial.printf("[UART] Received line: %s\\n", uartLastLine_${cleanUartId});`
    );
    routeDownstreamSignal(
      graph,
      uart.id,
      {
        kind: "string",
        expr: `uartLastLine_${cleanUartId}`,
        stringExpr: `uartLastLine_${cleanUartId}`,
      },
      "    ",
      loop
    );
    loop.push(`  }\n`);
  }

  // 3. Process BLE GATT RX write events (thread-safe spinlock mailbox)
  for (const ble of bleNodes) {
    const cleanBleId = sanitizeBleId(ble.id);
    loop.push(
      `  if (bleWriteEvent_${cleanBleId}) {`,
      `    char bleRxMsg[128];`,
      `    portENTER_CRITICAL(&bleMux_${cleanBleId});`,
      `    memcpy(bleRxMsg, bleWriteBuf_${cleanBleId}, sizeof(bleRxMsg));`,
      `    bleRxMsg[sizeof(bleRxMsg) - 1] = '\\0';`,
      `    bleWriteEvent_${cleanBleId} = false;`,
      `    portEXIT_CRITICAL(&bleMux_${cleanBleId});`,
      `    Serial.printf("[BLE] Dispatch write -> %s\\n", bleRxMsg);`
    );
    routeDownstreamSignal(
      graph,
      ble.id,
      { kind: "string", expr: "bleRxMsg", stringExpr: "bleRxMsg" },
      "    ",
      loop,
      new Set(),
      "write"
    );
    loop.push(`  }\n`);
  }

  // 4. Process Latch auto-resets
  const latchNodes = graph.nodes.filter((n) => n.type === "latch");
  for (const latch of latchNodes) {
    const cleanLatchId = sanitizeLogicId(latch.id);
    loop.push(`  updateLatch_${cleanLatchId}(now);`);
  }

  // 5. Flush dirty OLED displays once per loop tick (rate-limited)
  for (const oled of oledNodes) {
    const cleanOledId = sanitizeOledId(oled.id);
    loop.push(`  flushOled_${cleanOledId}(now);`);
  }

  return {
    headers: Array.from(headerSet),
    globals: [
      ...i2cSec.globals,
      ...oledSec.globals,
      ...uartSec.globals,
      ...bleSec.globals,
      ...logicSec.globals,
    ],
    setup,
    functions: [
      ...i2cSec.functions,
      ...oledSec.functions,
      ...uartSec.functions,
      ...bleSec.functions,
      ...logicSec.functions,
    ],
    loop,
  };
}
