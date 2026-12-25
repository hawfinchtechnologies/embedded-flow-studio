import { FlowGraph } from "./graph";

export type ProtocolType = "esp_now" | "mqtt" | "lora" | "ble" | "modbus" | "uart";

export type DeviceRole = "gateway" | "sensor_node" | "actuator" | "edge_controller";

export interface DeviceNode {
  id: string;
  name: string;
  targetId: "esp32" | "rp2040" | "stm32";
  role: DeviceRole;
  ipAddress?: string;
  macAddress?: string;
  flowGraph: FlowGraph;
  position: { x: number; y: number };
}

export interface TopologyLinkParameters {
  channelOrTopic?: string;
  frequencyMhz?: number;
  baudRate?: number;
  port?: number;
}

export interface TopologyLink {
  id: string;
  sourceDeviceId: string;
  targetDeviceId: string;
  protocol: ProtocolType;
  parameters: TopologyLinkParameters;
  bidirectional?: boolean;
}

export interface TopologyBundle {
  format: "etopology";
  version: "1.0.0";
  name: string;
  description?: string;
  createdAt: string;
  devices: DeviceNode[];
  links: TopologyLink[];
}
