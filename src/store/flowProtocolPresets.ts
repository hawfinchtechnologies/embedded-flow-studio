import type { Node, Edge } from "@xyflow/react";
import type { FlowNodeData } from "../types/graph";

/**
 * Milestone v0.3.0 Preset: Smart Sensor & OLED Hub
 * Integrates I2C Barometric Sensor, SSD1306 OLED Display, and BLE GATT Telemetry.
 */
export function getSmartSensorOledHubPreset(): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const nodes: Node<FlowNodeData>[] = [
    {
      id: "node_timer_proto",
      type: "interval_timer",
      position: { x: 50, y: 180 },
      data: {
        label: "Sample Clock",
        intervalMs: 1000,
        oneShot: false,
        startOnBoot: true,
      },
    },
    {
      id: "node_i2c_sensor_1",
      type: "i2c_sensor",
      position: { x: 380, y: 140 },
      data: {
        label: "I2C BMP280 Sensor",
        sensorType: "bmp280",
        i2cSda: 21,
        i2cScl: 22,
        i2cAddr: 0x76,
        outputKey: "temperature",
        pollIntervalMs: 1000,
      },
    },
    {
      id: "node_oled_1",
      type: "oled_display",
      position: { x: 740, y: 80 },
      data: {
        label: "SSD1306 Status OLED",
        displayTitle: "Smart Sensor Hub",
        displayLines: 2,
        i2cAddr: 0x3c,
        flipDisplay: false,
        showProgressBar: true,
      },
    },
    {
      id: "node_ble_1",
      type: "ble_notify",
      position: { x: 740, y: 280 },
      data: {
        label: "BLE GATT Broadcaster",
        deviceName: "ESP32-Sensor-Hub",
        serviceUuid: "4fafc201-1fb5-459e-8fcc-c5c9c331914b",
        charUuid: "beb5483e-36e1-4688-b7f5-ea07361b26a8",
        notifyOnChange: true,
        notifyIntervalMs: 1000,
      },
    },
  ];

  const edges: Edge[] = [
    {
      id: "e_proto_1",
      source: "node_timer_proto",
      sourceHandle: "trigger",
      target: "node_i2c_sensor_1",
      targetHandle: "trigger",
      animated: true,
    },
    {
      id: "e_proto_2",
      source: "node_i2c_sensor_1",
      sourceHandle: "value",
      target: "node_oled_1",
      targetHandle: "line_1",
      animated: true,
    },
    {
      id: "e_proto_3",
      source: "node_i2c_sensor_1",
      sourceHandle: "value",
      target: "node_oled_1",
      targetHandle: "progress",
      animated: true,
    },
    {
      id: "e_proto_4",
      source: "node_i2c_sensor_1",
      sourceHandle: "json",
      target: "node_ble_1",
      targetHandle: "notify",
      animated: true,
    },
  ];

  return { nodes, edges };
}
