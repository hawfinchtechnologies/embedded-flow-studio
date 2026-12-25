import { HardDrive, Layers, Network } from "lucide-react";
import type { NodePreset } from "./sidebarPresets";

export const ENTERPRISE_NODE_PRESETS: NodePreset[] = [
  {
    type: "spi_device",
    label: "SPI SD Logger",
    category: "io",
    icon: <HardDrive size={13} />,
    desc: "SD card rotating datalogger with CS routing & size threshold",
    color: "text-apple-amber",
    iconBg: "bg-apple-amber/10 border-apple-amber/25",
  },
  {
    type: "rtos_task",
    label: "FreeRTOS Task",
    category: "logic",
    icon: <Layers size={13} />,
    desc: "Pinned multi-core FreeRTOS task with stack & priority tuning",
    color: "text-apple-purple",
    iconBg: "bg-apple-purple/10 border-apple-purple/25",
  },
  {
    type: "modbus_tcp",
    label: "Modbus TCP",
    category: "cloud",
    icon: <Network size={13} />,
    desc: "Industrial Modbus TCP client/server over Wi-Fi (FC03/FC06/FC16)",
    color: "text-apple-teal",
    iconBg: "bg-apple-teal/10 border-apple-teal/25",
  },
];
