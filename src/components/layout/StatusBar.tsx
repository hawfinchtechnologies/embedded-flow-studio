import React from "react";
import { Terminal, Grid, CheckCircle, AlertCircle, AlertTriangle, Monitor, Activity } from "lucide-react";
import { useDeviceStore } from "../../store/useDeviceStore";
import { useFlowStore } from "../../store/useFlowStore";
import { useLogStore } from "../../store/useLogStore";
import { useConfigStore } from "../../store/useConfigStore";

interface StatusBarProps {
  activeBottomTab: "logs" | "pinout" | "serial" | "dashboard" | null;
  onToggleBottomTab: (tab: "logs" | "pinout" | "serial" | "dashboard") => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({ activeBottomTab, onToggleBottomTab }) => {
  const selectedDevice = useDeviceStore((s) => s.selectedDevice);
  const validationReport = useFlowStore((s) => s.validationReport);
  const logs = useLogStore((s) => s.logs);
  const config = useConfigStore((s) => s.config);

  const errorCount = validationReport?.errorCount || 0;
  const warningCount = validationReport?.warningCount || 0;

  return (
    <footer className="h-7 border-t border-apple-border bg-apple-surface px-3 flex items-center justify-between gap-3 text-[11px] select-none z-30 font-mono shrink-0">
      {/* Left: Device & Port Status */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              selectedDevice ? "bg-apple-green" : "bg-apple-muted/45"
            }`}
          />
          <span className="text-apple-text truncate">
            {selectedDevice ? `${selectedDevice.detectedChip} [${selectedDevice.portName}]` : "No Device Connected"}
          </span>
        </div>

        {selectedDevice && (
          <span className="text-apple-muted whitespace-nowrap">
            @{config?.serial.defaultBaudRate || 115200} bps
          </span>
        )}
      </div>

      {/* Center: Validation diagnostics */}
      <div className="hidden md:flex items-center gap-3 shrink-0">
        {errorCount === 0 && warningCount === 0 ? (
          <div className="flex items-center gap-1 text-apple-green whitespace-nowrap">
            <CheckCircle size={11} />
            <span>Hardware Graph Verified</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 whitespace-nowrap">
            {errorCount > 0 && (
              <span className="flex items-center gap-1 text-apple-red">
                <AlertCircle size={11} />
                {errorCount} Error{errorCount > 1 ? "s" : ""}
              </span>
            )}
            {warningCount > 0 && (
              <span className="flex items-center gap-1 text-apple-amber">
                <AlertTriangle size={11} />
                {warningCount} Warning{warningCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right: Drawer toggles */}
      <div className="flex items-center gap-1 shrink-0 font-sans">
        <button
          type="button"
          onClick={() => onToggleBottomTab("dashboard")}
          className={`px-2 py-0.5 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            activeBottomTab === "dashboard"
              ? "bg-apple-purple/15 text-apple-purple font-semibold"
              : "text-apple-muted hover:text-apple-text hover:bg-apple-cardHover"
          }`}
          title="Live Hardware Telemetry Dashboard"
        >
          <Activity size={11} />
          <span>Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleBottomTab("serial")}
          className={`px-2 py-0.5 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            activeBottomTab === "serial"
              ? "bg-apple-green/15 text-apple-green font-semibold"
              : "text-apple-muted hover:text-apple-text hover:bg-apple-cardHover"
          }`}
          title="Hardware Serial Monitor (Raw UART)"
        >
          <Monitor size={11} />
          <span>Serial Monitor</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleBottomTab("pinout")}
          className={`px-2 py-0.5 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            activeBottomTab === "pinout"
              ? "bg-apple-blue/15 text-apple-blue font-semibold"
              : "text-apple-muted hover:text-apple-text hover:bg-apple-cardHover"
          }`}
          title="Hardware Pinout Inspector"
        >
          <Grid size={11} />
          <span>Pinout</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleBottomTab("logs")}
          className={`px-2 py-0.5 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            activeBottomTab === "logs"
              ? "bg-apple-blue/15 text-apple-blue font-semibold"
              : "text-apple-muted hover:text-apple-text hover:bg-apple-cardHover"
          }`}
          title="Live System Console Logs"
        >
          <Terminal size={11} />
          <span>Live Logs</span>
          <span className="bg-apple-card border border-apple-border px-1 rounded text-[9px] font-mono">
            {logs.length}
          </span>
        </button>
      </div>
    </footer>
  );
};
