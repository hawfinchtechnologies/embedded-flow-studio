import React from "react";
import {
  Cpu, RefreshCw, CheckCircle2, AlertTriangle, Zap, Settings,
  Activity, Code, Lock, Unlock, Network, ShieldCheck,
  Sun, Moon, History, LayoutTemplate, Sparkles,
} from "lucide-react";
import { useDeviceStore } from "../../store/useDeviceStore";
import { useFlowStore } from "../../store/useFlowStore";
import { useConfigStore } from "../../store/useConfigStore";
import { useDialogStore } from "../../store/useDialogStore";
import { detectDeviceTargetMismatch, validateFlashTargetSelection } from "../../store/flashValidation";
import { FileMenu } from "./FileMenu";
import { UpdateStatusButton } from "./UpdateStatusButton";

interface TitleBarProps {
  onOpenSettings: () => void;
  onOpenDiagnostics: () => void;
  onOpenCode: () => void;
  onOpenHistory?: () => void;
  onOpenTemplates?: () => void;
  onOpenAi?: () => void;
  onOpenLock?: () => void;
  onOpenAudit?: () => void;
  onOpenTopology?: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  onOpenSettings,
  onOpenDiagnostics,
  onOpenCode,
  onOpenHistory,
  onOpenTemplates,
  onOpenAi,
  onOpenLock,
  onOpenAudit,
  onOpenTopology,
}) => {
  const devices = useDeviceStore((s) => s.devices);
  const selectedDevice = useDeviceStore((s) => s.selectedDevice);
  const selectDevice = useDeviceStore((s) => s.selectDevice);
  const isScanning = useDeviceStore((s) => s.isScanning);
  const scanDevices = useDeviceStore((s) => s.scanDevices);

  const validationReport = useFlowStore((s) => s.validationReport);
  const validateCurrentFlow = useFlowStore((s) => s.validateCurrentFlow);
  const startFlashing = useFlowStore((s) => s.startFlashing);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const requestTargetSelectionHighlight = useFlowStore((s) => s.requestTargetSelectionHighlight);
  const isFlashing = useFlowStore((s) => s.isFlashing);
  const flashProgress = useFlowStore((s) => s.flashProgress);
  const isLocked = useFlowStore((s) => s.isLocked);
  const config = useConfigStore((s) => s.config);
  const theme = useConfigStore((s) => s.theme);
  const toggleTheme = useConfigStore((s) => s.toggleTheme);

  const targetCheck = validateFlashTargetSelection(selectedTargetId, targets);
  const hasErrors = Boolean(validationReport && !validationReport.isValid);

  const handleFlash = async () => {
    if (!targetCheck.ok) {
      requestTargetSelectionHighlight();
      useDialogStore.getState().showToast(targetCheck.message, "error", 6000);
      return;
    }
    if (!selectedDevice) {
      useDialogStore.getState().showToast("No hardware device connected. Connect a board via USB and select its port before flashing.", "error", 5000);
      return;
    }
    const mismatchWarning = detectDeviceTargetMismatch(selectedDevice, selectedTargetId);
    if (mismatchWarning) {
      const proceed = await useDialogStore.getState().confirmDialog({
        title: "Hardware Target Mismatch",
        message: mismatchWarning,
        confirmLabel: "Flash Anyway",
        cancelLabel: "Cancel",
        tone: "danger",
      });
      if (!proceed) return;
    }
    const baudRate = config?.serial.defaultBaudRate || 115200;
    await startFlashing(selectedDevice.path, baudRate, false).catch(() => {});
  };

  return (
    <header className="h-11 border-b border-apple-border bg-apple-surface px-3 flex items-center justify-between gap-3 select-none z-30 shrink-0">
      {/* Left Zone: Brand, Version & File Menu */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div className="w-7 h-7 rounded-lg bg-apple-blue/15 border border-apple-blue/35 flex items-center justify-center text-apple-blue shrink-0">
          <Cpu size={15} />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-semibold text-xs text-apple-text tracking-tight whitespace-nowrap">
            Embedded Flow Studio
          </span>
          <span className="text-[10px] text-apple-muted font-mono bg-apple-card px-1.5 py-0.5 rounded border border-apple-border whitespace-nowrap">
            v{__APP_VERSION__}
          </span>
        </div>
        <div className="h-4 w-px bg-apple-border mx-0.5 shrink-0" />
        <FileMenu
          onOpenHistory={onOpenHistory}
          onOpenTemplates={onOpenTemplates}
          onOpenLock={onOpenLock}
          onOpenAudit={onOpenAudit}
          onOpenTopology={onOpenTopology}
        />
      </div>

      {/* Center Zone: Unified Hardware Selector + Validate + Code + Flash */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0">
        <div className="flex items-center h-7 bg-apple-card border border-apple-border rounded-lg px-1.5 gap-1">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              selectedDevice ? "bg-apple-green" : "bg-apple-muted/45"
            }`}
            title={selectedDevice ? "Hardware Connected" : "No Hardware Connected"}
          />
          <select
            value={selectedDevice?.path || ""}
            onChange={(e) => {
              const dev = devices.find((d) => d.path === e.target.value) || null;
              selectDevice(dev);
            }}
            aria-label="Select Hardware Device"
            className="bg-transparent text-apple-text text-[11px] font-mono focus:outline-none cursor-pointer max-w-[140px] md:max-w-[175px] truncate pr-1"
            title={
              selectedDevice
                ? `${selectedDevice.detectedChip} (${selectedDevice.portName})`
                : "Select Connected Microcontroller"
            }
          >
            {devices.length === 0 ? (
              <option value="" disabled className="bg-apple-surface text-apple-muted">
                No Hardware
              </option>
            ) : (
              devices.map((d) => (
                <option key={d.path} value={d.path} className="bg-apple-surface text-apple-text">
                  {d.detectedChip} ({d.portName})
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={() => scanDevices()}
            disabled={isScanning}
            className="p-1 rounded hover:bg-apple-cardHover text-apple-muted hover:text-apple-text transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            title="Rescan USB Ports"
            aria-label="Rescan USB Ports"
          >
            <RefreshCw size={12} className={isScanning ? "animate-spin" : ""} />
          </button>

          <button
            type="button"
            onClick={onOpenDiagnostics}
            className={`p-1 rounded hover:bg-apple-cardHover transition-colors whitespace-nowrap shrink-0 ${
              selectedDevice ? "text-apple-blue" : "text-apple-muted hover:text-apple-text"
            }`}
            title="Inspect Hardware Device Diagnostics"
            aria-label="Inspect Hardware Device Diagnostics"
          >
            <Activity size={12} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => validateCurrentFlow()}
          className="studio-btn-secondary h-7 px-2.5 text-[11px] relative"
          title={
            validationReport
              ? `Validation: ${validationReport.isValid ? "Passed (0 errors)" : `${validationReport.errorCount} error(s)`}`
              : "Validate Flow against Hardware Rules"
          }
          aria-label="Validate Flow"
        >
          {validationReport?.isValid ? (
            <CheckCircle2 size={13} className="text-apple-green shrink-0" />
          ) : (
            <AlertTriangle size={13} className="text-apple-amber shrink-0" />
          )}
          <span>Validate</span>
          {validationReport && validationReport.errorCount > 0 && (
            <span className="ml-0.5 bg-apple-red text-white px-1 rounded-full text-[9px] font-mono leading-tight">
              {validationReport.errorCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenCode}
          className="studio-btn-secondary h-7 px-2.5 text-[11px]"
          title="View & Export Bare-Metal Firmware Code"
          aria-label="View Firmware Code"
        >
          <Code size={13} className="text-apple-purple shrink-0" />
          <span>Code</span>
        </button>

        <button
          type="button"
          onClick={handleFlash}
          disabled={!selectedDevice || isFlashing || (targetCheck.ok && hasErrors)}
          className={`h-7 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            !selectedDevice || (targetCheck.ok && hasErrors)
              ? "bg-apple-card border border-apple-border text-apple-muted cursor-not-allowed opacity-55"
              : !targetCheck.ok
              ? "bg-apple-amber/15 border border-apple-amber/50 text-apple-amber hover:bg-apple-amber/25"
              : isFlashing
              ? "bg-apple-blue/20 border border-apple-blue/40 text-apple-blue"
              : "bg-apple-blue hover:bg-apple-blue/90 text-white shadow-glow"
          }`}
          title={
            !selectedDevice
              ? "No Hardware Connected — Plug in device to flash"
              : !targetCheck.ok
              ? "Select Target Silicon before flashing"
              : hasErrors
              ? "Resolve validation errors before flashing"
              : `Flash Bare-Metal Firmware to ${selectedDevice.detectedChip} (${selectedDevice.portName})`
          }
          aria-label="Flash Hardware"
        >
          <Zap size={13} className={isFlashing ? "animate-pulse" : "fill-current"} />
          <span>{isFlashing ? `Flashing ${flashProgress?.percentage ?? 0}%` : "Flash"}</span>
        </button>
      </div>

      {/* Right Zone: Studio Tools + Divider + Theme & Settings */}
      <div className="flex items-center gap-1 shrink-0">
        {onOpenTemplates && (
          <button
            type="button"
            onClick={onOpenTemplates}
            className="studio-icon-btn"
            title="Browse Hardware Flow Templates"
            aria-label="Flow Templates"
          >
            <LayoutTemplate size={14} className="text-apple-blue" />
          </button>
        )}

        {onOpenHistory && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="studio-icon-btn"
            title="Flow Version History & Time Machine"
            aria-label="Version History"
          >
            <History size={14} className="text-apple-teal" />
          </button>
        )}

        {onOpenTopology && (
          <button
            type="button"
            onClick={onOpenTopology}
            className="studio-icon-btn"
            title="Multi-Device Topology Studio"
            aria-label="Multi-Device Topology"
          >
            <Network size={14} className="text-apple-green" />
          </button>
        )}

        {onOpenAi && (
          <button
            type="button"
            onClick={onOpenAi}
            className="studio-icon-btn"
            title="AI Flow Synthesizer & Hardware Advisor"
            aria-label="AI Hardware Advisor"
          >
            <Sparkles size={14} className="text-apple-amber" />
          </button>
        )}

        {onOpenAudit && (
          <button
            type="button"
            onClick={onOpenAudit}
            className="studio-icon-btn"
            title="Signed Audit Trail Journal"
            aria-label="Audit Trail"
          >
            <ShieldCheck size={14} className="text-apple-purple" />
          </button>
        )}

        {onOpenLock && (
          <button
            type="button"
            onClick={onOpenLock}
            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              isLocked
                ? "border-apple-amber/50 bg-apple-amber/15 text-apple-amber hover:bg-apple-amber/25"
                : "border-apple-border bg-apple-card hover:bg-apple-cardHover text-apple-muted hover:text-apple-text"
            }`}
            title={isLocked ? "Flow Locked (Parameter-Only Mode)" : "Lock Flow (Parameter Protection)"}
            aria-label="Flow Lock"
          >
            {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
          </button>
        )}

        <div className="h-4 w-px bg-apple-border mx-1 shrink-0" />

        <UpdateStatusButton />

        <button
          type="button"
          onClick={toggleTheme}
          className="studio-icon-btn"
          title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
          aria-label={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
        >
          {theme === "dark" ? (
            <Sun size={14} className="text-apple-amber" />
          ) : (
            <Moon size={14} className="text-apple-purple" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="studio-icon-btn"
          title="Open Studio Settings"
          aria-label="Open Studio Settings"
        >
          <Settings size={14} />
        </button>
      </div>
    </header>
  );
};
