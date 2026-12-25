import React from "react";
import {
  Cpu,
  Globe,
  Code2,
  Moon,
  Wifi,
  CloudUpload,
  CloudDownload,
  SlidersHorizontal,
  LogIn,
  LogOut,
  Filter,
  Activity,
  Radio,
  Braces,
  ArrowRightLeft,
  GitCompare,
  Clock,
  Gauge,
  Monitor,
  Bluetooth,
  GitBranch,
  Calculator,
} from "lucide-react";
import { INDUSTRIAL_NODE_PRESETS } from "./sidebarIndustrialPresets";
import { ENTERPRISE_NODE_PRESETS } from "./sidebarEnterprisePresets";

export type AccordionCategoryId = "io" | "cloud" | "logic" | "power";

export interface NodePreset {
  type: string;
  label: string;
  category: AccordionCategoryId;
  icon: React.ReactNode;
  desc: string;
  color: string;
  iconBg: string;
}

export interface CategoryMeta {
  id: AccordionCategoryId;
  label: string;
  icon: React.ReactNode;
}

export const CATEGORIES_META: CategoryMeta[] = [
  {
    id: "io",
    label: "I/O Peripherals",
    icon: <Cpu size={13} className="text-apple-blue" />,
  },
  {
    id: "cloud",
    label: "Cloud & Networking",
    icon: <Globe size={13} className="text-apple-teal" />,
  },
  {
    id: "logic",
    label: "Data & Logic",
    icon: <Code2 size={13} className="text-apple-purple" />,
  },
  {
    id: "power",
    label: "Power Management",
    icon: <Moon size={13} className="text-apple-amber" />,
  },
];

const IO_BADGE = "bg-apple-blue/10 border-apple-blue/25";
const AMBER_BADGE = "bg-apple-amber/10 border-apple-amber/25";
const TEAL_BADGE = "bg-apple-teal/10 border-apple-teal/25";
const GREEN_BADGE = "bg-apple-green/10 border-apple-green/25";
const PURPLE_BADGE = "bg-apple-purple/10 border-apple-purple/25";

const BASE_NODE_PRESETS: NodePreset[] = [
  {
    type: "gpio_in",
    label: "Digital Input",
    category: "io",
    icon: <LogIn size={13} />,
    desc: "Pushbuttons, limit switches, sensor digital inputs",
    color: "text-apple-blue",
    iconBg: IO_BADGE,
  },
  {
    type: "gpio_out",
    label: "Digital Output",
    category: "io",
    icon: <LogOut size={13} />,
    desc: "Relays, status LEDs, solenoids, actuators",
    color: "text-apple-blue",
    iconBg: IO_BADGE,
  },
  {
    type: "debounce",
    label: "Debounce Filter",
    category: "io",
    icon: <Filter size={13} />,
    desc: "Eliminates mechanical contact bounce noise",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "pwm_out",
    label: "PWM Actuator",
    category: "io",
    icon: <SlidersHorizontal size={13} />,
    desc: "Hardware PWM LEDC duty & frequency control",
    color: "text-apple-amber",
    iconBg: AMBER_BADGE,
  },
  {
    type: "adc_in",
    label: "Analog Input",
    category: "io",
    icon: <Activity size={13} />,
    desc: "12-bit ADC voltage sampling with attenuation control",
    color: "text-apple-amber",
    iconBg: AMBER_BADGE,
  },
  {
    type: "i2c_sensor",
    label: "I²C Sensor Bus",
    category: "io",
    icon: <Cpu size={13} />,
    desc: "Multi-sensor I²C bus reader (BMP280, SHT31, MPU6050)",
    color: "text-apple-blue",
    iconBg: IO_BADGE,
  },
  {
    type: "oled_display",
    label: "OLED Display",
    category: "io",
    icon: <Monitor size={13} />,
    desc: "SSD1306 128x64 display with text & progress bar",
    color: "text-apple-blue",
    iconBg: IO_BADGE,
  },
  {
    type: "uart_node",
    label: "UART Serial",
    category: "io",
    icon: <Radio size={13} />,
    desc: "Hardware Serial1/2 transceiver with line parsing",
    color: "text-apple-blue",
    iconBg: IO_BADGE,
  },
  {
    type: "wifi",
    label: "Wi-Fi Station",
    category: "cloud",
    icon: <Wifi size={13} />,
    desc: "Station network configuration & auto-reconnection",
    color: "text-apple-teal",
    iconBg: TEAL_BADGE,
  },
  {
    type: "mqtt_pub",
    label: "MQTT Publish",
    category: "cloud",
    icon: <CloudUpload size={13} />,
    desc: "Publish telemetry & events to broker topics",
    color: "text-apple-green",
    iconBg: GREEN_BADGE,
  },
  {
    type: "mqtt_sub",
    label: "MQTT Subscribe",
    category: "cloud",
    icon: <CloudDownload size={13} />,
    desc: "Receive real-time commands & payload messages",
    color: "text-apple-green",
    iconBg: GREEN_BADGE,
  },
  {
    type: "web_server",
    label: "WebServer",
    category: "cloud",
    icon: <Globe size={13} />,
    desc: "On-chip live telemetry dashboard & REST API",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "esp_now",
    label: "ESP-NOW Link",
    category: "cloud",
    icon: <Radio size={13} />,
    desc: "Peer-to-peer 2.4GHz packet link (<3ms latency)",
    color: "text-apple-blue",
    iconBg: IO_BADGE,
  },
  {
    type: "ble_notify",
    label: "BLE GATT",
    category: "cloud",
    icon: <Bluetooth size={13} />,
    desc: "ESP32 BLE GATT notify broadcaster and receiver",
    color: "text-apple-teal",
    iconBg: TEAL_BADGE,
  },
  {
    type: "json_extract",
    label: "JSON Extract",
    category: "logic",
    icon: <Braces size={13} />,
    desc: "Zero-heap stack extractor for numeric & string fields",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "math_map",
    label: "Math Scaler",
    category: "logic",
    icon: <ArrowRightLeft size={13} />,
    desc: "Linear re-scaling [inMin, inMax] -> [outMin, outMax] with clamping",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "threshold",
    label: "Threshold",
    category: "logic",
    icon: <GitCompare size={13} />,
    desc: "Evaluates comparator condition into digital HIGH/LOW",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "custom_code",
    label: "Custom Logic",
    category: "logic",
    icon: <Code2 size={13} />,
    desc: "Inline C/C++ data transformation snippet",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "proc_stats",
    label: "Proc Telemetry",
    category: "logic",
    icon: <Activity size={13} />,
    desc: "Real silicon temperature, free heap & uptime metrics",
    color: "text-apple-green",
    iconBg: GREEN_BADGE,
  },
  {
    type: "interval_timer",
    label: "Interval Timer",
    category: "logic",
    icon: <Clock size={13} />,
    desc: "Hardware FreeRTOS periodic and one-shot pulse trigger",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "signal_filter",
    label: "Signal Filter",
    category: "logic",
    icon: <Filter size={13} />,
    desc: "EMA, SMA & Median digital signal conditioning",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "string_format",
    label: "String Format",
    category: "logic",
    icon: <Braces size={13} />,
    desc: "Multi-socket template formatting for JSON and telemetry",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "rate_limiter",
    label: "Rate Limiter",
    category: "logic",
    icon: <Gauge size={13} />,
    desc: "Suppresses update storms and chattering with deadbands",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "logic_gate",
    label: "Logic Gate",
    category: "logic",
    icon: <GitBranch size={13} />,
    desc: "AND, OR, NAND, NOR, XOR combinatorial gate",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "latch",
    label: "SR Latch",
    category: "logic",
    icon: <SlidersHorizontal size={13} />,
    desc: "Set-Reset flip-flop and pulse stretcher",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "counter",
    label: "Pulse Counter",
    category: "logic",
    icon: <Calculator size={13} />,
    desc: "Pulse counter with divisor and overflow trigger",
    color: "text-apple-purple",
    iconBg: PURPLE_BADGE,
  },
  {
    type: "deep_sleep",
    label: "Deep Sleep",
    category: "power",
    icon: <Moon size={13} />,
    desc: "Deep sleep (~10µA battery) with timer & RTC wakeup",
    color: "text-apple-amber",
    iconBg: AMBER_BADGE,
  },
];

export const ALL_NODE_PRESETS: NodePreset[] = [
  ...BASE_NODE_PRESETS,
  ...INDUSTRIAL_NODE_PRESETS,
  ...ENTERPRISE_NODE_PRESETS,
];
