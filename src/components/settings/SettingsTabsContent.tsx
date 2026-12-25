import React from "react";
import type { AppConfig } from "../../types/settings";
import { SoftwareUpdateCard } from "./SoftwareUpdateCard";

export type SettingsTabId = "serial" | "target" | "mqtt" | "system";

const BAUD_RATES = [9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600, 1500000, 2000000];

interface SettingsTabsContentProps {
  activeTab: SettingsTabId;
  formData: AppConfig;
  setFormData: React.Dispatch<React.SetStateAction<AppConfig>>;
}

export const SettingsTabsContent: React.FC<SettingsTabsContentProps> = ({
  activeTab,
  formData,
  setFormData,
}) => {
  if (activeTab === "serial") {
    return (
      <div className="space-y-4">
        <div>
          <label className="font-semibold text-apple-text block mb-1.5">
            Default Flashing Baud Rate
          </label>
          <select
            value={formData.serial.defaultBaudRate}
            onChange={(e) =>
              setFormData({
                ...formData,
                serial: { ...formData.serial, defaultBaudRate: Number(e.target.value) },
              })
            }
            className="studio-select w-full py-2 font-mono"
          >
            {BAUD_RATES.map((b) => (
              <option key={b} value={b}>
                {b} bps {b === 115200 ? "(Standard)" : b === 921600 ? "(High-Speed)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="font-semibold text-apple-text block mb-1.5">
            Serial Timeout (Milliseconds)
          </label>
          <input
            type="number"
            value={formData.serial.readTimeoutMs}
            onChange={(e) =>
              setFormData({
                ...formData,
                serial: { ...formData.serial, readTimeoutMs: Number(e.target.value) },
              })
            }
            className="studio-input w-full py-2 font-mono"
          />
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl border border-apple-border bg-apple-card">
          <div>
            <span className="font-semibold text-apple-text block">DTR/RTS Reset Pulse</span>
            <span className="text-[11px] text-apple-muted">
              Asserts DTR/RTS signals to put MCU into bootloader mode
            </span>
          </div>
          <input
            type="checkbox"
            checked={formData.serial.dtrRtsReset}
            onChange={(e) =>
              setFormData({
                ...formData,
                serial: { ...formData.serial, dtrRtsReset: e.target.checked },
              })
            }
            className="accent-apple-blue w-4 h-4 cursor-pointer"
          />
        </div>
      </div>
    );
  }

  if (activeTab === "target") {
    return (
      <div className="space-y-4">
        <div>
          <label className="font-semibold text-apple-text block mb-1.5">Default MCU Family</label>
          <select
            value={formData.target.defaultMcuFamily}
            onChange={(e) =>
              setFormData({
                ...formData,
                target: { ...formData.target, defaultMcuFamily: e.target.value },
              })
            }
            className="studio-select w-full py-2 font-mono"
          >
            <option value="esp32">ESP32-WROOM-32 (Espressif)</option>
            <option value="esp32s3">ESP32-S3 (Dual-Core + Native USB)</option>
            <option value="esp32c3">ESP32-C3 (Single-Core RISC-V)</option>
            <option value="esp32c6">ESP32-C6 (Wi-Fi 6 + BLE 5.3 + 802.15.4)</option>
            <option value="esp8266">ESP8266 Family (Espressif)</option>
            <option value="rp2040">RP2040 (Raspberry Pi Pico)</option>
            <option value="stm32">STM32 Family (STMicroelectronics)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-semibold text-apple-text block mb-1.5">Flash Mode</label>
            <select
              value={formData.target.defaultFlashMode}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  target: { ...formData.target, defaultFlashMode: e.target.value },
                })
              }
              className="studio-select w-full py-2 font-mono"
            >
              <option value="dio">DIO (Dual I/O)</option>
              <option value="qio">QIO (Quad I/O)</option>
              <option value="dout">DOUT</option>
              <option value="qout">QOUT</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-apple-text block mb-1.5">Flash Frequency</label>
            <select
              value={formData.target.defaultFlashFreq}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  target: { ...formData.target, defaultFlashFreq: e.target.value },
                })
              }
              className="studio-select w-full py-2 font-mono"
            >
              <option value="40m">40 MHz</option>
              <option value="80m">80 MHz</option>
            </select>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "mqtt") {
    return (
      <div className="space-y-4">
        <div>
          <label className="font-semibold text-apple-text block mb-1.5">
            Default MQTT Broker Host
          </label>
          <input
            type="text"
            value={formData.mqtt.defaultBroker}
            onChange={(e) =>
              setFormData({
                ...formData,
                mqtt: { ...formData.mqtt, defaultBroker: e.target.value },
              })
            }
            className="studio-input w-full py-2 font-mono"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-semibold text-apple-text block mb-1.5">Port</label>
            <input
              type="number"
              value={formData.mqtt.defaultPort}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  mqtt: { ...formData.mqtt, defaultPort: Number(e.target.value) },
                })
              }
              className="studio-input w-full py-2 font-mono"
            />
          </div>
          <div>
            <label className="font-semibold text-apple-text block mb-1.5">
              Keep-Alive (Seconds)
            </label>
            <input
              type="number"
              value={formData.mqtt.keepAliveSeconds}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  mqtt: { ...formData.mqtt, keepAliveSeconds: Number(e.target.value) },
                })
              }
              className="studio-input w-full py-2 font-mono"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="font-semibold text-apple-text block mb-1.5">Color Theme</label>
        <select
          value={formData.system.theme || "dark"}
          onChange={(e) =>
            setFormData({
              ...formData,
              system: { ...formData.system, theme: e.target.value },
            })
          }
          className="studio-select w-full py-2 font-mono"
        >
          <option value="dark">Precision Dark Studio</option>
          <option value="light">Daylight Light Studio</option>
        </select>
      </div>

      <div>
        <label className="font-semibold text-apple-text block mb-1.5">
          Logging Verbosity Level
        </label>
        <select
          value={formData.system.logLevel}
          onChange={(e) =>
            setFormData({
              ...formData,
              system: { ...formData.system, logLevel: e.target.value },
            })
          }
          className="studio-select w-full py-2 font-mono"
        >
          <option value="trace">TRACE (Verbose hardware telemetry)</option>
          <option value="debug">DEBUG (Diagnostic detail)</option>
          <option value="info">INFO (Standard operations)</option>
          <option value="warn">WARN (Non-critical anomalies)</option>
          <option value="error">ERROR (Failures only)</option>
        </select>
      </div>

      <div>
        <label className="font-semibold text-apple-text block mb-1.5">
          Log Retention Period (Days)
        </label>
        <input
          type="number"
          value={formData.system.logRetentionDays}
          onChange={(e) =>
            setFormData({
              ...formData,
              system: { ...formData.system, logRetentionDays: Number(e.target.value) },
            })
          }
          className="studio-input w-full py-2 font-mono"
        />
      </div>

      <SoftwareUpdateCard />
    </div>
  );
};
