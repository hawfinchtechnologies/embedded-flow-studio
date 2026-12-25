import { Cpu, Radio, CloudUpload, ShieldCheck } from "lucide-react";
import type { NodePreset } from "./sidebarPresets";

export const INDUSTRIAL_NODE_PRESETS: NodePreset[] = [
  {
    type: "modbus_rtu",
    label: "RS485 Modbus",
    category: "io",
    icon: <Cpu size={13} />,
    desc: "RS485 Modbus RTU PLC & VFD master (FC03/FC06)",
    color: "text-apple-amber",
    iconBg: "bg-apple-amber/10 border-apple-amber/25",
  },
  {
    type: "lora_p2p",
    label: "LoRa P2P",
    category: "cloud",
    icon: <Radio size={13} />,
    desc: "SX1276/8 long-range RF telemetry (433/868/915 MHz)",
    color: "text-apple-teal",
    iconBg: "bg-apple-teal/10 border-apple-teal/25",
  },
  {
    type: "ota_update",
    label: "OTA Update",
    category: "cloud",
    icon: <CloudUpload size={13} />,
    desc: "Wireless ArduinoOTA mDNS & HTTP binary update",
    color: "text-apple-teal",
    iconBg: "bg-apple-teal/10 border-apple-teal/25",
  },
  {
    type: "mqtt_tls",
    label: "TLS MQTT",
    category: "cloud",
    icon: <ShieldCheck size={13} />,
    desc: "Port 8883 AWS/Azure IoT client with X.509 mTLS",
    color: "text-apple-teal",
    iconBg: "bg-apple-teal/10 border-apple-teal/25",
  },
];
