import type { Node, Edge } from "@xyflow/react";
import type { FlowNodeData } from "../types/graph";

/**
 * Milestone v0.4.0 Preset: Industrial Modbus & LoRa Gateway
 * Polls RS485 Modbus power meter, formats telemetry JSON, dispatches over LoRa P2P sub-1GHz,
 * and maintains OTA wireless flash capability.
 */
export function getIndustrialGatewayPreset(): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const nodes: Node<FlowNodeData>[] = [
    {
      id: "node_wifi_ind",
      type: "wifi",
      position: { x: 60, y: 20 },
      data: {
        label: "Wi-Fi Network",
        ssid: "Factory_Industrial_WLAN",
      },
    },
    {
      id: "node_modbus_1",
      type: "modbus_rtu",
      position: { x: 60, y: 270 },
      data: {
        label: "RS485 Power Meter",
        slaveId: 1,
        functionCode: 3,
        registerAddr: 1,
        registerCount: 1,
        baudRate: 9600,
        dePin: 4,
        pollIntervalMs: 1000,
      },
    },
    {
      id: "node_fmt_1",
      type: "string_format",
      position: { x: 420, y: 270 },
      data: {
        label: "Telemetry JSON Formatter",
        template: '{"meter_kwh":{{slot_0}}}',
      },
    },
    {
      id: "node_ota_1",
      type: "ota_update",
      position: { x: 780, y: 20 },
      data: {
        label: "OTA Flash Receiver",
        otaMode: "arduino_ota",
        otaPort: 3232,
        otaPassword: "esp32-flow-admin",
      },
    },
    {
      id: "node_lora_1",
      type: "lora_p2p",
      position: { x: 780, y: 270 },
      data: {
        label: "LoRa P2P Transmitter",
        frequencyMhz: 915.0,
        spreadingFactor: 7,
        bandwidthKhz: 125.0,
        codingRate: 5,
        txPowerDbm: 17,
        spiCsPin: 5,
        resetPin: 14,
        irqPin: 2,
      },
    },
  ];

  const edges: Edge[] = [
    {
      id: "edge_modbus_to_fmt",
      source: "node_modbus_1",
      sourceHandle: "value",
      target: "node_fmt_1",
      targetHandle: "slot_0",
      animated: true,
    },
    {
      id: "edge_fmt_to_lora",
      source: "node_fmt_1",
      sourceHandle: "formatted",
      target: "node_lora_1",
      targetHandle: "tx",
      animated: true,
    },
  ];

  return { nodes, edges };
}
