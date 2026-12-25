import React, { useState, useEffect } from "react";
import { X, Save, Sliders, Cpu, Cloud, Terminal } from "lucide-react";
import { useConfigStore } from "../../store/useConfigStore";
import { useDialogStore } from "../../store/useDialogStore";
import type { AppConfig } from "../../types/settings";
import { SettingsTabsContent, type SettingsTabId } from "./SettingsTabsContent";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const createDefaultConfig = (theme: "dark" | "light"): AppConfig => ({
  serial: {
    defaultBaudRate: 115200,
    readTimeoutMs: 1000,
    dtrRtsReset: true,
    autoConnect: false,
  },
  target: {
    defaultMcuFamily: "esp32",
    defaultFlashMode: "dio",
    defaultFlashFreq: "40m",
  },
  mqtt: {
    defaultBroker: "broker.emqx.io",
    defaultPort: 1883,
    clientIdPrefix: "efs-",
    keepAliveSeconds: 60,
  },
  system: {
    logLevel: "info",
    logRetentionDays: 14,
    enableTelemetryStream: true,
    theme,
  },
});

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const config = useConfigStore((s) => s.config);
  const theme = useConfigStore((s) => s.theme);
  const setTheme = useConfigStore((s) => s.setTheme);
  const saveConfig = useConfigStore((s) => s.saveConfig);
  const isSaving = useConfigStore((s) => s.isSaving);
  const showToast = useDialogStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<SettingsTabId>("serial");
  const [formData, setFormData] = useState<AppConfig>(() => createDefaultConfig(theme));

  useEffect(() => {
    if (!isOpen) return;
    if (config) {
      setFormData(JSON.parse(JSON.stringify(config)));
    } else {
      setFormData(createDefaultConfig(theme));
    }
  }, [config, isOpen, theme]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (formData.system.theme === "dark" || formData.system.theme === "light") {
      setTheme(formData.system.theme);
    }
    await saveConfig(formData);
    showToast("Studio preferences saved.", "success");
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio Preferences"
      className="studio-modal-backdrop select-none"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-[620px] max-h-[85vh]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-apple-blue/15 text-apple-blue border border-apple-blue/30">
              <Sliders size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-apple-text">Studio Preferences</h2>
              <p className="text-[11px] text-apple-muted">
                Hardware, communication, and protocol configuration
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close settings" className="studio-icon-btn">
            <X size={15} />
          </button>
        </div>

        <div className="flex border-b border-apple-border px-5 bg-apple-elevated/40 text-xs shrink-0 overflow-x-auto">
          {[
            { id: "serial" as const, label: "Serial & USB", icon: <Sliders size={13} /> },
            { id: "target" as const, label: "Target Defaults", icon: <Cpu size={13} /> },
            { id: "mqtt" as const, label: "Network & MQTT", icon: <Cloud size={13} /> },
            { id: "system" as const, label: "System & Logs", icon: <Terminal size={13} /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2.5 border-b-2 font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? "border-apple-blue text-apple-blue"
                  : "border-transparent text-apple-muted hover:text-apple-text"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto text-xs flex-1">
          <SettingsTabsContent
            activeTab={activeTab}
            formData={formData}
            setFormData={setFormData}
          />
        </div>

        <div className="studio-modal-footer justify-end">
          <button type="button" onClick={onClose} className="studio-btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving}
            className="studio-btn-primary"
          >
            <Save size={13} />
            <span>{isSaving ? "Saving..." : "Save Preferences"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
