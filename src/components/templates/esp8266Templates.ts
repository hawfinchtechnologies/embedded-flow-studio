import type { TemplateDefinition } from "./templateData";

export const ESP8266_TEMPLATES: TemplateDefinition[] = [
  {
    id: "esp8266_env_node",
    title: "ESP8266 Smart Wi-Fi Environmental Node",
    description:
      "Samples a BMP280 I2C environmental sensor on GPIO4 (D2) / GPIO5 (D1) via a non-blocking millis() timer, updates a local SSD1306 OLED, and publishes telemetry over Wi-Fi MQTT.",
    category: "Industrial",
    targetId: "esp8266",
    difficulty: "Beginner",
    tags: ["ESP8266", "BMP280", "OLED SSD1306", "I2C D2/D1", "MQTT"],
    graph: {
      targetId: "esp8266",
      nodes: [
        {
          id: "e8266_env_tmr",
          type: "interval_timer",
          position: { x: 80, y: 170 },
          data: { label: "5s Cadence", intervalMs: 5000, startOnBoot: true },
        },
        {
          id: "e8266_env_i2c",
          type: "i2c_sensor",
          position: { x: 340, y: 170 },
          data: {
            label: "BMP280 Sensor",
            sensorType: "bmp280",
            i2cSda: 4,
            i2cScl: 5,
            i2cAddr: 118,
            pollIntervalMs: 5000,
          },
        },
        {
          id: "e8266_env_oled",
          type: "oled_display",
          position: { x: 640, y: 80 },
          data: {
            label: "Local OLED",
            i2cSda: 4,
            i2cScl: 5,
            i2cAddr: 60,
            displayTitle: "ESP8266 Env Node",
          },
        },
        {
          id: "e8266_env_wifi",
          type: "wifi",
          position: { x: 340, y: 30 },
          data: { label: "Station Wi-Fi", ssid: "Workshop_WLAN" },
        },
        {
          id: "e8266_env_mqtt",
          type: "mqtt_pub",
          position: { x: 640, y: 240 },
          data: {
            label: "MQTT Telemetry",
            broker: "broker.emqx.io",
            port: 1883,
            topic: "esp8266/env/telemetry",
            qos: 1,
          },
        },
      ],
      edges: [
        { id: "e_env_1", source: "e8266_env_tmr", sourceHandle: "trigger", target: "e8266_env_i2c", targetHandle: "trigger", animated: true },
        { id: "e_env_2", source: "e8266_env_i2c", sourceHandle: "value", target: "e8266_env_oled", targetHandle: "line_1", animated: true },
        { id: "e_env_3", source: "e8266_env_i2c", sourceHandle: "json", target: "e8266_env_mqtt", targetHandle: "payload", animated: true },
      ],
    },
  },
  {
    id: "esp8266_battery_soil",
    title: "ESP8266 Battery Soil Monitor (Deep Sleep)",
    description:
      "Reads 10-bit capacitive soil moisture on A0 (Pin 17), applies EMA smoothing, uploads telemetry over Wi-Fi MQTT, and enters timed ESP.deepSleep (bridge GPIO16/D0 -> RST).",
    category: "Agriculture",
    targetId: "esp8266",
    difficulty: "Intermediate",
    tags: ["ESP8266", "10-bit A0", "EMA Filter", "Deep Sleep", "GPIO16->RST"],
    graph: {
      targetId: "esp8266",
      nodes: [
        {
          id: "e8266_soil_adc",
          type: "adc_in",
          position: { x: 80, y: 170 },
          data: {
            label: "Soil Probe (A0)",
            pin: 17,
            adcPin: 17,
            voltageRef: 3.3,
            samplesAvg: 8,
            intervalMs: 1000,
          },
        },
        {
          id: "e8266_soil_flt",
          type: "signal_filter",
          position: { x: 350, y: 170 },
          data: { label: "EMA Filter", filterType: "ema", alpha: 0.25 },
        },
        {
          id: "e8266_soil_wifi",
          type: "wifi",
          position: { x: 350, y: 30 },
          data: { label: "Field Wi-Fi", ssid: "Greenhouse_WLAN" },
        },
        {
          id: "e8266_soil_mqtt",
          type: "mqtt_pub",
          position: { x: 640, y: 90 },
          data: {
            label: "Soil MQTT Sync",
            broker: "broker.emqx.io",
            port: 1883,
            topic: "esp8266/soil/moisture",
            qos: 1,
          },
        },
        {
          id: "e8266_soil_sleep",
          type: "deep_sleep",
          position: { x: 640, y: 250 },
          data: {
            label: "Timed Deep Sleep",
            sleepMode: "deep",
            sleepSeconds: 300,
          },
        },
      ],
      edges: [
        { id: "e_soil_1", source: "e8266_soil_adc", sourceHandle: "voltage", target: "e8266_soil_flt", targetHandle: "in", animated: true },
        { id: "e_soil_2", source: "e8266_soil_flt", sourceHandle: "out", target: "e8266_soil_mqtt", targetHandle: "payload", animated: true },
        { id: "e_soil_3", source: "e8266_soil_flt", sourceHandle: "out", target: "e8266_soil_sleep", targetHandle: "trigger", animated: true },
      ],
    },
  },
];
