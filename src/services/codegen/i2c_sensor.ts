import type { FlowNode } from "../../types/graph";
import { escapeCString } from "./utils";
import { emitI2cDriver } from "./i2c_drivers";

export interface I2cSensorSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
}

export function sanitizeI2cId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateI2cSensorSection(
  nodes: FlowNode[],
  triggeredI2cIds: Set<string> = new Set()
): I2cSensorSection {
  const headers = new Set<string>();
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];

  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [] };
  }

  headers.add("#include <Wire.h>");

  nodes.forEach((n) => {
    const cleanId = sanitizeI2cId(n.id);
    const sensorType = escapeCString(n.data.sensorType || "bmp280");
    const addr = n.data.i2cAddr ?? 0x76;
    const key = escapeCString(n.data.outputKey || "temperature");
    const addrHex = `0x${addr.toString(16).toUpperCase().padStart(2, "0")}`;

    const driver = emitI2cDriver(cleanId, sensorType, addr, key);
    driver.headers.forEach((h) => headers.add(h));

    globals.push(
      `// --- I2C Sensor: ${cleanId} (${sensorType.toUpperCase()} @ ${addrHex}) ---`,
      ...driver.globals
    );
    if (!triggeredI2cIds.has(n.id)) {
      globals.push(`static unsigned long lastI2cPoll_${cleanId} = 0;`);
    }

    setup.push(
      `  // Initialize I2C Sensor: ${cleanId} (${sensorType} @ ${addrHex})`,
      ...driver.setup
    );

    functions.push(...driver.functions);
  });

  return {
    headers: Array.from(headers),
    globals,
    setup,
    functions,
  };
}
