import type { Node, Edge } from "@xyflow/react";
import type { FlowNodeData } from "../types/graph";
import { DEFAULT_CUSTOM_CODE_SNIPPET } from "./flowDefaults";

export function getMqttTelemetryPreset(): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const nodes: Node<FlowNodeData>[] = [
    {
      id: "node_wifi_1",
      type: "wifi",
      position: { x: 80, y: 140 },
      data: { label: "Wi-Fi Station", ssid: "Your_WiFi_SSID", password: "Your_Password" },
    },
    {
      id: "node_stats_1",
      type: "proc_stats",
      position: { x: 400, y: 140 },
      data: {
        label: "Processor Telemetry",
        intervalMs: 2000,
        includeTemp: true,
        includeHeap: true,
        includeUptime: true,
      },
    },
    {
      id: "node_mqtt_1",
      type: "mqtt_pub",
      position: { x: 740, y: 140 },
      data: {
        label: "MQTT Publisher",
        broker: "broker.emqx.io",
        port: 1883,
        topic: "esp32/stats",
        qos: 0,
      },
    },
  ];

  const edges: Edge[] = [
    {
      id: "e_stats_mqtt",
      source: "node_stats_1",
      sourceHandle: "stats",
      target: "node_mqtt_1",
      targetHandle: "payload",
      animated: true,
    },
  ];

  return { nodes, edges };
}

export function getEndToEndPipelinePreset(): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const nodes: Node<FlowNodeData>[] = [
    {
      id: "node_wifi_1",
      type: "wifi",
      position: { x: 60, y: 80 },
      data: {
        label: "Wi-Fi Station",
        ssid: "Factory_IoT_WLAN",
        password: "Factory_Password",
      },
    },
    {
      id: "node_mqtt_sub_1",
      type: "mqtt_sub",
      position: { x: 60, y: 220 },
      data: {
        label: "MQTT Subscriber",
        broker: "broker.emqx.io",
        port: 1883,
        topic: "factory/fan/speed",
        qos: 0,
      },
    },
    {
      id: "node_custom_1",
      type: "custom_code",
      position: { x: 380, y: 220 },
      data: {
        label: "Custom Logic (Scale 0-100% to PWM)",
        returnType: "float",
        codeSnippet: DEFAULT_CUSTOM_CODE_SNIPPET,
      },
    },
    {
      id: "node_pwm_1",
      type: "pwm_out",
      position: { x: 720, y: 140 },
      data: {
        label: "Fan PWM Motor",
        pin: 18,
        frequency: 5000,
        resolution: 8,
        initialDuty: 0,
        pwmChannel: 0,
      },
    },
    {
      id: "node_do_1",
      type: "gpio_out",
      position: { x: 720, y: 340 },
      data: {
        label: "Status Indicator",
        pin: 2,
      },
    },
  ];

  const edges: Edge[] = [
    {
      id: "e_sub_custom",
      source: "node_mqtt_sub_1",
      sourceHandle: "payload",
      target: "node_custom_1",
      targetHandle: "payload",
      animated: true,
    },
    {
      id: "e_custom_pwm",
      source: "node_custom_1",
      sourceHandle: "out",
      target: "node_pwm_1",
      targetHandle: "duty",
      animated: true,
    },
    {
      id: "e_sub_led",
      source: "node_mqtt_sub_1",
      sourceHandle: "trigger",
      target: "node_do_1",
      targetHandle: "in",
      animated: true,
    },
  ];

  return { nodes, edges };
}

export function getJsonParserPipelinePreset(): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const nodes: Node<FlowNodeData>[] = [
    {
      id: "node_wifi_1",
      type: "wifi",
      position: { x: 60, y: 80 },
      data: {
        label: "Wi-Fi Station",
        ssid: "Factory_IoT_WLAN",
        password: "Factory_Password",
      },
    },
    {
      id: "node_mqtt_sub_1",
      type: "mqtt_sub",
      position: { x: 60, y: 220 },
      data: {
        label: "MQTT Ingress Telemetry",
        broker: "broker.emqx.io",
        port: 1883,
        topic: "factory/fan/telemetry",
        qos: 0,
      },
    },
    {
      id: "node_json_1",
      type: "json_extract",
      position: { x: 380, y: 220 },
      data: {
        label: "JSON Speed Extractor",
        jsonKey: "speed",
      },
    },
    {
      id: "node_math_1",
      type: "math_map",
      position: { x: 700, y: 140 },
      data: {
        label: "Speed to PWM Scaler",
        inMin: 0,
        inMax: 100,
        outMin: 0,
        outMax: 255,
        clamp: true,
      },
    },
    {
      id: "node_thresh_1",
      type: "threshold",
      position: { x: 700, y: 340 },
      data: {
        label: "Speed Alarm (>=80%)",
        operator: ">=",
        threshold: 80,
      },
    },
    {
      id: "node_pwm_1",
      type: "pwm_out",
      position: { x: 1020, y: 140 },
      data: {
        label: "PWM Motor Driver",
        pin: 18,
        frequency: 5000,
        resolution: 8,
        initialDuty: 0,
        pwmChannel: 0,
      },
    },
    {
      id: "node_do_1",
      type: "gpio_out",
      position: { x: 1020, y: 340 },
      data: {
        label: "Alarm Status Relay",
        pin: 2,
      },
    },
  ];

  const edges: Edge[] = [
    {
      id: "e_sub_json",
      source: "node_mqtt_sub_1",
      sourceHandle: "payload",
      target: "node_json_1",
      targetHandle: "payload",
      animated: true,
    },
    {
      id: "e_json_math",
      source: "node_json_1",
      sourceHandle: "value",
      target: "node_math_1",
      targetHandle: "in",
      animated: true,
    },
    {
      id: "e_math_pwm",
      source: "node_math_1",
      sourceHandle: "out",
      target: "node_pwm_1",
      targetHandle: "duty",
      animated: true,
    },
    {
      id: "e_json_thresh",
      source: "node_json_1",
      sourceHandle: "value",
      target: "node_thresh_1",
      targetHandle: "in",
      animated: true,
    },
    {
      id: "e_thresh_do",
      source: "node_thresh_1",
      sourceHandle: "out",
      target: "node_do_1",
      targetHandle: "in",
      animated: true,
    },
  ];

  return { nodes, edges };
}

export function getSensorTelemetryPipelinePreset(): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const nodes: Node<FlowNodeData>[] = [
    {
      id: "node_wifi_1",
      type: "wifi",
      position: { x: 60, y: 60 },
      data: { label: "Wi-Fi Station", ssid: "Factory_IoT_WLAN", password: "Factory_Password" },
    },
    {
      id: "node_timer_1",
      type: "interval_timer",
      position: { x: 60, y: 200 },
      data: { label: "Sensor Poll Timer", intervalMs: 1000, oneShot: false, startOnBoot: true },
    },
    {
      id: "node_adc_1",
      type: "adc_in",
      position: { x: 340, y: 200 },
      data: { label: "Analog Sensor", pin: 34, adcPin: 34, attenuation: "11db", voltageRef: 3.3, samplesAvg: 8 },
    },
    {
      id: "node_filter_1",
      type: "signal_filter",
      position: { x: 620, y: 200 },
      data: { label: "Signal Smoothing", filterType: "ema", alpha: 0.25 },
    },
    {
      id: "node_rate_1",
      type: "rate_limiter",
      position: { x: 900, y: 200 },
      data: { label: "Rate Limiter", mode: "rate", minIntervalMs: 500 },
    },
    {
      id: "node_fmt_1",
      type: "string_format",
      position: { x: 1180, y: 200 },
      data: { label: "Telemetry Formatter", inputCount: 1, template: '{"voltage":{{slot_0}}}', precision: 2 },
    },
    {
      id: "node_mqtt_1",
      type: "mqtt_pub",
      position: { x: 1460, y: 200 },
      data: { label: "MQTT Publisher", broker: "broker.emqx.io", port: 1883, topic: "factory/sensor/telemetry", qos: 0 },
    },
  ];

  const edges: Edge[] = [
    { id: "e_timer_adc", source: "node_timer_1", sourceHandle: "trigger", target: "node_adc_1", targetHandle: "trigger", animated: true },
    { id: "e_adc_filter", source: "node_adc_1", sourceHandle: "voltage", target: "node_filter_1", targetHandle: "in", animated: true },
    { id: "e_filter_rate", source: "node_filter_1", sourceHandle: "out", target: "node_rate_1", targetHandle: "in", animated: true },
    { id: "e_rate_fmt", source: "node_rate_1", sourceHandle: "out", target: "node_fmt_1", targetHandle: "slot_0", animated: true },
    { id: "e_fmt_mqtt", source: "node_fmt_1", sourceHandle: "out", target: "node_mqtt_1", targetHandle: "payload", animated: true },
  ];

  return { nodes, edges };
}

