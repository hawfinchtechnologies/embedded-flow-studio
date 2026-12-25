import React, { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  Zap,
  Braces,
  Activity,
  Monitor,
  Radio,
  Lock,
  ChevronDown,
  Layers,
} from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";
import { useDialogStore } from "../../store/useDialogStore";

interface CanvasUtilityBarProps {
  nodeCount: number;
  edgeCount: number;
  isLocked: boolean;
  onPresetLoaded?: () => void;
}

export const CanvasUtilityBar: React.FC<CanvasUtilityBarProps> = ({
  nodeCount,
  edgeCount,
  isLocked,
  onPresetLoaded,
}) => {
  const loadMqttTelemetryPreset = useFlowStore((s) => s.loadMqttTelemetryPreset);
  const loadEndToEndPipelinePreset = useFlowStore((s) => s.loadEndToEndPipelinePreset);
  const loadJsonParserPipelinePreset = useFlowStore((s) => s.loadJsonParserPipelinePreset);
  const loadSensorTelemetryPipelinePreset = useFlowStore((s) => s.loadSensorTelemetryPipelinePreset);
  const loadSmartSensorOledHubPreset = useFlowStore((s) => s.loadSmartSensorOledHubPreset);
  const loadIndustrialGatewayPreset = useFlowStore((s) => s.loadIndustrialGatewayPreset);
  const showToast = useDialogStore((s) => s.showToast);

  const [presetsOpen, setPresetsOpen] = useState(false);
  const presetsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (presetsMenuRef.current && !presetsMenuRef.current.contains(e.target as Node)) {
        setPresetsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const presetItems = [
    {
      id: "industrial",
      title: "Industrial Gateway",
      summary: "RS485 Modbus → Formatter → LoRa P2P & OTA",
      icon: <Radio size={13} className="text-apple-amber" />,
      load: loadIndustrialGatewayPreset,
    },
    {
      id: "smart-hub",
      title: "Smart Sensor Hub",
      summary: "I²C Sensor → OLED Display → BLE Notify",
      icon: <Monitor size={13} className="text-apple-blue" />,
      load: loadSmartSensorOledHubPreset,
    },
    {
      id: "sensor-telemetry",
      title: "Sensor Telemetry Pipeline",
      summary: "Timer → ADC → Filter → Rate Limiter → MQTT",
      icon: <Activity size={13} className="text-apple-teal" />,
      load: loadSensorTelemetryPipelinePreset,
    },
    {
      id: "json-telemetry",
      title: "JSON Telemetry Pipeline",
      summary: "MQTT Ingress → JSON Extract → Math Scaler → Actuators",
      icon: <Braces size={13} className="text-apple-green" />,
      load: loadJsonParserPipelinePreset,
    },
    {
      id: "ingress-pwm",
      title: "Ingress → PWM Pipeline",
      summary: "MQTT Ingress → Custom Logic → PWM Actuator",
      icon: <Zap size={13} className="text-apple-amber" />,
      load: loadEndToEndPipelinePreset,
    },
    {
      id: "mqtt-telemetry",
      title: "MQTT Telemetry Flow",
      summary: "Wi-Fi → Processor Telemetry → MQTT Publish",
      icon: <Sparkles size={13} className="text-apple-purple" />,
      load: loadMqttTelemetryPreset,
    },
  ];

  return (
    <div ref={presetsMenuRef} className="absolute top-3 right-3 z-20 flex items-center gap-2">
      <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-apple-surface/95 border border-apple-border shadow-sm text-[11px] font-mono text-apple-muted select-none">
        <Layers size={12} className="text-apple-blue shrink-0" />
        <span className="whitespace-nowrap">
          {nodeCount} nodes · {edgeCount} wires
        </span>
        {isLocked && (
          <span className="inline-flex items-center gap-1 ml-1 pl-1.5 border-l border-apple-border text-apple-amber font-sans font-semibold">
            <Lock size={10} /> Locked
          </span>
        )}
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setPresetsOpen((prev) => !prev)}
          aria-label="Flow Presets"
          aria-expanded={presetsOpen}
          className="studio-btn-secondary h-8 px-3 bg-apple-surface/95 shadow-sm"
        >
          <Sparkles size={13} className="text-apple-blue shrink-0" />
          <span>Presets</span>
          <ChevronDown
            size={12}
            className={`text-apple-muted transition-transform duration-150 ${
              presetsOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {presetsOpen && (
          <div className="absolute right-0 mt-1.5 w-80 rounded-xl bg-apple-surface border border-apple-borderStrong shadow-apple py-1.5 z-50">
            <div className="px-3 py-1.5 border-b border-apple-border flex items-center justify-between">
              <span className="text-[11px] font-semibold text-apple-text">Starter Flow Presets</span>
              <span className="text-[10px] font-mono text-apple-muted">{presetItems.length} flows</span>
            </div>
            <div className="p-1 space-y-0.5">
              {presetItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.load();
                    setPresetsOpen(false);
                    onPresetLoaded?.();
                    showToast(`Loaded "${item.title}" preset.`, "success");
                  }}
                  className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg hover:bg-apple-cardHover transition-colors text-left"
                >
                  <span className="mt-0.5 w-6 h-6 rounded-md bg-apple-card border border-apple-border flex items-center justify-center shrink-0">
                    {item.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-apple-text truncate">
                      {item.title}
                    </span>
                    <span className="block text-[11px] text-apple-muted truncate">
                      {item.summary}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
