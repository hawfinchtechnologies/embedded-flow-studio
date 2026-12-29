import React, { useState, useEffect, useCallback, useRef } from "react";
import { TitleBar } from "./components/layout/TitleBar";
import { Sidebar } from "./components/layout/Sidebar";
import { StatusBar } from "./components/layout/StatusBar";
import { FlowCanvas } from "./components/canvas/FlowCanvas";
import { PinoutView } from "./components/canvas/PinoutView";
import { LogViewer } from "./components/logs/LogViewer";
import { SerialMonitor } from "./components/serial/SerialMonitor";
import { SettingsModal } from "./components/settings/SettingsModal";
import { DeviceDiagnosticModal } from "./components/devices/DeviceDiagnosticModal";
import { CodeExportModal } from "./components/codegen/CodeExportModal";
import { TelemetryDashboard } from "./components/dashboard/TelemetryDashboard";
import { VersionHistoryModal } from "./components/history/VersionHistoryModal";
import { TemplateBrowserModal } from "./components/templates/TemplateBrowserModal";
import { AiAssistantModal } from "./components/ai/AiAssistantModal";
import { SubflowInspectorModal } from "./components/nodes/SubflowInspectorModal";
import { FlowLockModal } from "./components/flowlock/FlowLockModal";
import { AuditLogModal } from "./components/audit/AuditLogModal";
import { TopologyCanvasModal } from "./components/topology/TopologyCanvasModal";
import { UpdateModal } from "./components/updater/UpdateModal";
import { DialogHost } from "./components/ui/DialogHost";
import { ToastHost } from "./components/ui/ToastHost";
import { useConfigStore } from "./store/useConfigStore";
import { useDeviceStore } from "./store/useDeviceStore";
import { useDialogStore } from "./store/useDialogStore";
import { useFlowStore } from "./store/useFlowStore";
import { useLogStore } from "./store/useLogStore";
import { useTelemetryStore } from "./store/useTelemetryStore";
import { useUpdaterStore } from "./store/useUpdaterStore";
import { isTauriEnvironment, TauriApi } from "./services/tauri";
import { generateFirmware, type CodegenLayout, type GeneratedCode } from "./services/codegen";
import { toFlowGraph } from "./store/flowStoreActions";

const DRAWER_HEIGHT_KEY = "embedded_flow_studio_drawer_height";
const MIN_DRAWER_HEIGHT = 160;
const MAX_DRAWER_HEIGHT = 520;
const DEFAULT_DRAWER_HEIGHT = 264;

const clampDrawerHeight = (value: number) =>
  Math.max(MIN_DRAWER_HEIGHT, Math.min(MAX_DRAWER_HEIGHT, value));

const getInitialDrawerHeight = (): number => {
  if (typeof localStorage === "undefined") return DEFAULT_DRAWER_HEIGHT;
  const saved = Number(localStorage.getItem(DRAWER_HEIGHT_KEY));
  return Number.isFinite(saved) && saved >= MIN_DRAWER_HEIGHT
    ? clampDrawerHeight(saved)
    : DEFAULT_DRAWER_HEIGHT;
};

export const App: React.FC = () => {
  const [activeBottomTab, setActiveBottomTab] = useState<"logs" | "pinout" | "serial" | "dashboard" | null>("serial");
  const [drawerHeight, setDrawerHeight] = useState<number>(getInitialDrawerHeight);
  const [isResizingDrawer, setIsResizingDrawer] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [isLockOpen, setIsLockOpen] = useState(false);
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const [isTopologyOpen, setIsTopologyOpen] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<GeneratedCode | null>(null);
  const [obfuscateSecrets, setObfuscateSecrets] = useState(true);
  const [codeLayout, setCodeLayout] = useState<CodegenLayout>("modular");
  const drawerHeightRef = useRef(drawerHeight);
  drawerHeightRef.current = drawerHeight;

  const loadConfig = useConfigStore((s) => s.loadConfig);
  const scanDevices = useDeviceStore((s) => s.scanDevices);
  const selectedDevice = useDeviceStore((s) => s.selectedDevice);
  const initTargets = useFlowStore((s) => s.initTargets);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const nodes = useFlowStore((s) => s.nodes);
  const edges = useFlowStore((s) => s.edges);
  const loadHistoricalLogs = useLogStore((s) => s.loadHistoricalLogs);
  const addLog = useLogStore((s) => s.addLog);
  const restoreWorkspace = useFlowStore((s) => s.restoreWorkspace);
  const initTelemetryListener = useTelemetryStore((s) => s.initTelemetryListener);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);

  const currentTarget = targets.find((t) => t.id === selectedTargetId) || null;

  useEffect(() => {
    loadConfig();
    scanDevices();
    initTargets();
    restoreWorkspace();
    loadHistoricalLogs();

    let unlistenLogs: (() => void) | undefined;
    let unlistenFlash: (() => void) | undefined;
    let unlistenTelemetry: (() => void) | undefined;

    TauriApi.onLogStream((entry) => {
      addLog(entry);
    }).then((unlisten) => {
      unlistenLogs = unlisten;
    });

    TauriApi.onFlashProgress((progress) => {
      useFlowStore.setState({ flashProgress: progress, isFlashing: !progress.isComplete });
      if (progress.error) {
        useDialogStore.getState().showToast(progress.error, "error", 7000);
      } else if (progress.isComplete && progress.step === "COMPLETE") {
        useDialogStore.getState().showToast(
          progress.detail || "Firmware flashed successfully.",
          "success",
          5000
        );
      }
    }).then((unlisten) => {
      unlistenFlash = unlisten;
    });

    initTelemetryListener().then((unlisten) => {
      unlistenTelemetry = unlisten;
    });

    if (isTauriEnvironment()) {
      void checkForUpdates({ silent: true });
    }

    return () => {
      if (unlistenLogs) unlistenLogs();
      if (unlistenFlash) unlistenFlash();
      if (unlistenTelemetry) unlistenTelemetry();
    };
  }, [loadConfig, scanDevices, initTargets, restoreWorkspace, loadHistoricalLogs, addLog, initTelemetryListener, checkForUpdates]);

  const handleDrawerResizeStart = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = drawerHeightRef.current;
    setIsResizingDrawer(true);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const nextHeight = clampDrawerHeight(startHeight + (startY - moveEvent.clientY));
      setDrawerHeight(nextHeight);
    };

    const onMouseUp = () => {
      setIsResizingDrawer(false);
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(DRAWER_HEIGHT_KEY, String(drawerHeightRef.current));
      }
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }, []);

  const handleToggleBottomTab = (tab: "logs" | "pinout" | "serial" | "dashboard") => {
    setActiveBottomTab((prev) => (prev === tab ? null : tab));
  };

  const handleOpenCode = (obfuscate = obfuscateSecrets) => {
    const code = generateFirmware(
      toFlowGraph(nodes, edges, selectedTargetId),
      { obfuscateSecrets: obfuscate, layout: codeLayout }
    );
    setGeneratedCode(code);
    setIsCodeModalOpen(true);
  };

  const handleToggleObfuscation = (obfuscate: boolean) => {
    setObfuscateSecrets(obfuscate);
    const code = generateFirmware(
      toFlowGraph(nodes, edges, selectedTargetId),
      { obfuscateSecrets: obfuscate, layout: codeLayout }
    );
    setGeneratedCode(code);
  };

  const handleToggleLayout = (layout: CodegenLayout) => {
    setCodeLayout(layout);
    const code = generateFirmware(
      toFlowGraph(nodes, edges, selectedTargetId),
      { obfuscateSecrets, layout }
    );
    setGeneratedCode(code);
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-apple-bg overflow-hidden text-apple-text">
      <TitleBar
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenDiagnostics={() => setIsDiagnosticsOpen(true)}
        onOpenCode={handleOpenCode}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenTemplates={() => setIsTemplatesOpen(true)}
        onOpenAi={() => setIsAiOpen(true)}
        onOpenLock={() => setIsLockOpen(true)}
        onOpenAudit={() => setIsAuditOpen(true)}
        onOpenTopology={() => setIsTopologyOpen(true)}
      />

      <div className="flex-1 flex overflow-hidden relative min-h-0">
        <Sidebar />

        <div className="flex-1 flex flex-col overflow-hidden relative min-w-0 min-h-0">
          <div className="flex-1 relative min-h-0">
            <FlowCanvas onOpenLock={() => setIsLockOpen(true)} />
          </div>

          {activeBottomTab && (
            <div
              style={{ height: `${drawerHeight}px` }}
              className="relative border-t border-apple-border bg-apple-surface z-20 shrink-0 flex flex-col"
            >
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label="Resize bottom panel"
                onMouseDown={handleDrawerResizeStart}
                className={`h-[3px] -mt-[2px] w-full cursor-row-resize z-30 transition-colors ${
                  isResizingDrawer ? "bg-apple-blue" : "hover:bg-apple-blue/60"
                }`}
              />
              <div className="flex-1 min-h-0 overflow-hidden">
                {activeBottomTab === "dashboard" && <TelemetryDashboard />}
                {activeBottomTab === "serial" && <SerialMonitor />}
                {activeBottomTab === "logs" && <LogViewer />}
                {activeBottomTab === "pinout" && <PinoutView />}
              </div>
            </div>
          )}
        </div>
      </div>

      <StatusBar
        activeBottomTab={activeBottomTab}
        onToggleBottomTab={handleToggleBottomTab}
      />

      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />

      <DeviceDiagnosticModal
        isOpen={isDiagnosticsOpen}
        onClose={() => setIsDiagnosticsOpen(false)}
        device={selectedDevice}
        target={currentTarget}
      />

      <CodeExportModal
        isOpen={isCodeModalOpen}
        onClose={() => setIsCodeModalOpen(false)}
        generatedCode={generatedCode}
        portPath={selectedDevice?.path}
        target={currentTarget}
        targetId={selectedTargetId}
        onToggleObfuscation={handleToggleObfuscation}
        onToggleLayout={handleToggleLayout}
      />

      <VersionHistoryModal isOpen={isHistoryOpen} onClose={() => setIsHistoryOpen(false)} />
      <TemplateBrowserModal isOpen={isTemplatesOpen} onClose={() => setIsTemplatesOpen(false)} />
      <AiAssistantModal isOpen={isAiOpen} onClose={() => setIsAiOpen(false)} />
      <SubflowInspectorModal />
      <FlowLockModal isOpen={isLockOpen} onClose={() => setIsLockOpen(false)} />
      <AuditLogModal isOpen={isAuditOpen} onClose={() => setIsAuditOpen(false)} />
      <TopologyCanvasModal isOpen={isTopologyOpen} onClose={() => setIsTopologyOpen(false)} />
      <UpdateModal />

      <DialogHost />
      <ToastHost />
    </div>
  );
};

export default App;
