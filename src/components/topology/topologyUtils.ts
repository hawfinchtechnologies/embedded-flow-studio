import type { TopologyBundle, DeviceNode, TopologyLink } from "../../types/topology";

export function createDefaultTopology(): TopologyBundle {
  const devices: DeviceNode[] = [
    {
      id: "dev-gw-01",
      name: "Industrial Gateway",
      targetId: "esp32",
      role: "gateway",
      ipAddress: "192.168.1.50",
      macAddress: "24:6F:28:B2:3C:A0",
      flowGraph: { targetId: "esp32", nodes: [], edges: [] },
      position: { x: 350, y: 150 },
    },
    {
      id: "dev-sensor-01",
      name: "Remote Tank Sensor",
      targetId: "esp32",
      role: "sensor_node",
      flowGraph: { targetId: "esp32", nodes: [], edges: [] },
      position: { x: 100, y: 350 },
    },
    {
      id: "dev-actuator-01",
      name: "Valve Actuator Node",
      targetId: "rp2040",
      role: "actuator",
      flowGraph: { targetId: "rp2040", nodes: [], edges: [] },
      position: { x: 600, y: 350 },
    },
  ];

  const links: TopologyLink[] = [
    {
      id: "link-01",
      sourceDeviceId: "dev-sensor-01",
      targetDeviceId: "dev-gw-01",
      protocol: "esp_now",
      parameters: { channelOrTopic: "Channel 1" },
      bidirectional: true,
    },
    {
      id: "link-02",
      sourceDeviceId: "dev-gw-01",
      targetDeviceId: "dev-actuator-01",
      protocol: "uart",
      parameters: { baudRate: 115200 },
      bidirectional: true,
    },
  ];

  return {
    format: "etopology",
    version: "1.0.0",
    name: "Factory Floor Network",
    description: "Multi-MCU distributed telemetry and valve control topology",
    createdAt: new Date().toISOString(),
    devices,
    links,
  };
}

export function validateTopology(bundle: TopologyBundle): { isValid: boolean; diagnostics: string[] } {
  const diagnostics: string[] = [];
  const deviceMap = new Map(bundle.devices.map((d) => [d.id, d]));

  for (const link of bundle.links) {
    const src = deviceMap.get(link.sourceDeviceId);
    const dst = deviceMap.get(link.targetDeviceId);

    if (!src) {
      diagnostics.push(`Link '${link.id}' references non-existent source device '${link.sourceDeviceId}'`);
      continue;
    }
    if (!dst) {
      diagnostics.push(`Link '${link.id}' references non-existent target device '${link.targetDeviceId}'`);
      continue;
    }

    if (link.protocol === "esp_now") {
      if (src.targetId !== "esp32" || dst.targetId !== "esp32") {
        diagnostics.push(
          `ESP-NOW link between '${src.name}' and '${dst.name}' requires ESP32 on both endpoints.`
        );
      }
    }

    if (link.protocol === "modbus" && (!link.parameters.port && !link.parameters.baudRate)) {
      diagnostics.push(`Modbus link between '${src.name}' and '${dst.name}' missing port or baudRate parameter.`);
    }
  }

  return {
    isValid: diagnostics.length === 0,
    diagnostics,
  };
}

export function exportTopologyBundle(bundle: TopologyBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function importTopologyBundle(jsonStr: string): TopologyBundle {
  const parsed = JSON.parse(jsonStr);
  if (parsed.format !== "etopology" || !Array.isArray(parsed.devices) || !Array.isArray(parsed.links)) {
    throw new Error("Invalid .etopology bundle format");
  }
  return parsed as TopologyBundle;
}
