import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { DiscoveredDevice, TargetDefinition, CapabilityDefinition, HealthReport } from "../types/device";
import type { AppConfig } from "../types/settings";
import type { FlowGraph, ValidationReport, FlashProgress, SnapshotSummary, HardwareAdvice } from "../types/graph";
import type { LogEntry } from "../types/logs";
import type { AuditEvent, AuditVerificationReport } from "../types/audit";

export const isTauriEnvironment = (): boolean => {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
};

export const TauriApi = {
  // Device interrogation
  async scanDevices(): Promise<DiscoveredDevice[]> {
    if (!isTauriEnvironment()) return [];
    return await invoke<DiscoveredDevice[]>("scan_devices");
  },

  // Configuration management (strictly camelCase parameters)
  async getConfig(): Promise<AppConfig> {
    if (!isTauriEnvironment()) {
      return {
        serial: { defaultBaudRate: 115200, readTimeoutMs: 1000, dtrRtsReset: true, autoConnect: true },
        target: { defaultMcuFamily: "esp32", defaultFlashMode: "dio", defaultFlashFreq: "40m" },
        mqtt: { defaultBroker: "broker.hivemq.com", defaultPort: 1883, clientIdPrefix: "flow-studio", keepAliveSeconds: 60 },
        system: { logLevel: "info", logRetentionDays: 14, enableTelemetryStream: true, theme: "dark" },
      };
    }
    return await invoke<AppConfig>("get_config");
  },

  async updateConfig(newConfig: AppConfig): Promise<void> {
    if (!isTauriEnvironment()) return;
    await invoke("update_config", { newConfig });
  },

  // Target registry
  async listTargets(): Promise<TargetDefinition[]> {
    if (!isTauriEnvironment()) return [];
    return await invoke<TargetDefinition[]>("list_targets");
  },

  async listCapabilities(): Promise<CapabilityDefinition[]> {
    if (!isTauriEnvironment()) return [];
    return await invoke<CapabilityDefinition[]>("list_capabilities");
  },

  // Flow validation & Flashing
  async validateFlow(graph: FlowGraph): Promise<ValidationReport> {
    if (!isTauriEnvironment()) {
      return { isValid: true, errorCount: 0, warningCount: 0, diagnostics: [] };
    }
    return await invoke<ValidationReport>("validate_flow", { graph });
  },

  async flashFlow(req: {
    portPath: string;
    targetId: string;
    baudRate: number;
    eraseAll: boolean;
    sourceCode?: string;
    files?: { path: string; content: string }[];
  }): Promise<void> {
    if (!isTauriEnvironment()) return;
    await invoke("flash_flow", { req });
  },

  // Flow persistence (authenticated encrypted binary container)
  async saveFlow(graph: FlowGraph, filePath?: string): Promise<string> {
    if (!isTauriEnvironment()) {
      localStorage.setItem("embedded_flow_studio_workspace", JSON.stringify(graph));
      return "browser-local-storage";
    }
    return await invoke<string>("save_flow", { graph, filePath });
  },

  async loadFlow(filePath?: string): Promise<FlowGraph | null> {
    if (!isTauriEnvironment()) {
      const stored = localStorage.getItem("embedded_flow_studio_workspace");
      return stored ? JSON.parse(stored) : null;
    }
    return await invoke<FlowGraph | null>("load_flow", { filePath });
  },

  async pickOpenFlowFile(): Promise<string | null> {
    if (!isTauriEnvironment()) return null;
    return await invoke<string | null>("pick_open_flow_file");
  },

  async pickSaveFlowFile(defaultName?: string): Promise<string | null> {
    if (!isTauriEnvironment()) return null;
    return await invoke<string | null>("pick_save_flow_file", { defaultName });
  },

  // Snapshot & Version History IPC
  async saveFlowSnapshot(graph: FlowGraph, label?: string): Promise<SnapshotSummary> {
    if (!isTauriEnvironment()) {
      const summary: SnapshotSummary = {
        id: `snap_${Date.now()}`,
        timestamp: Date.now(),
        label: label || "Manual Snapshot",
        nodeCount: graph.nodes.length,
        edgeCount: graph.edges.length,
        targetId: graph.targetId,
      };
      return summary;
    }
    return await invoke<SnapshotSummary>("save_flow_snapshot", { graph, label });
  },

  async listFlowSnapshots(): Promise<SnapshotSummary[]> {
    if (!isTauriEnvironment()) return [];
    return await invoke<SnapshotSummary[]>("list_flow_snapshots");
  },

  async loadFlowSnapshot(id: string): Promise<FlowGraph> {
    if (!isTauriEnvironment()) throw new Error("Snapshots unavailable in browser preview");
    return await invoke<FlowGraph>("load_flow_snapshot", { id });
  },

  async deleteFlowSnapshot(id: string): Promise<void> {
    if (!isTauriEnvironment()) return;
    await invoke("delete_flow_snapshot", { id });
  },

  async restoreFlowSnapshot(id: string): Promise<FlowGraph> {
    if (!isTauriEnvironment()) throw new Error("Snapshots unavailable in browser preview");
    return await invoke<FlowGraph>("restore_flow_snapshot", { id });
  },

  // AI & Hardware Advisor IPC
  async explainHardwareConstraint(targetId: string, query: string): Promise<HardwareAdvice> {
    if (!isTauriEnvironment()) {
      return {
        topic: "General Hardware Advice",
        severity: "INFO",
        explanation: "Hardware advice preview.",
        recommendation: "Check hardware target pinout.",
        safeAlternatives: [16, 17, 18, 19, 21, 22, 23],
      };
    }
    return await invoke<HardwareAdvice>("explain_hardware_constraint", { targetId, query });
  },

  async generateFlowFromPrompt(prompt: string, targetId: string): Promise<FlowGraph> {
    if (!isTauriEnvironment()) {
      return { targetId, nodes: [], edges: [] };
    }
    return await invoke<FlowGraph>("generate_flow_from_prompt", { prompt, targetId });
  },

  // Log management
  async getRecentLogs(maxLines?: number): Promise<LogEntry[]> {
    if (!isTauriEnvironment()) return [];
    return await invoke<LogEntry[]>("get_recent_logs", { maxLines });
  },

  // Serial Monitor IPC
  async startSerialMonitor(portPath: string, baudRate: number): Promise<void> {
    if (!isTauriEnvironment()) return;
    await invoke("start_serial_monitor", { portPath, baudRate });
  },

  async stopSerialMonitor(): Promise<void> {
    if (!isTauriEnvironment()) return;
    await invoke("stop_serial_monitor");
  },

  async sendSerialData(data: string): Promise<void> {
    if (!isTauriEnvironment()) return;
    await invoke("send_serial_data", { data });
  },

  async getSerialMonitorStatus(): Promise<boolean> {
    if (!isTauriEnvironment()) return false;
    return await invoke<boolean>("get_serial_monitor_status");
  },

  // Toolchain and system diagnostics
  async checkSystemHealth(): Promise<HealthReport> {
    if (!isTauriEnvironment()) {
      return {
        isHealthy: true,
        arduinoCliInstalled: false,
        arduinoCliPath: null,
        arduinoCliVersion: null,
        serialPermissionOk: true,
        serialGroups: [],
        warnings: ["Running in web browser mode"],
        compilerPaths: [],
      };
    }
    return await invoke<HealthReport>("check_system_health");
  },

  // Cryptographic Audit Journal IPC
  async getAuditEvents(): Promise<AuditEvent[]> {
    if (!isTauriEnvironment()) return [];
    return await invoke<AuditEvent[]>("get_audit_events");
  },

  async verifyAuditLog(): Promise<AuditVerificationReport> {
    if (!isTauriEnvironment()) {
      return {
        isValid: true,
        totalEvents: 0,
        tamperedCount: 0,
        verifiedAt: new Date().toISOString(),
        diagnostics: [],
      };
    }
    return await invoke<AuditVerificationReport>("verify_audit_log");
  },

  async exportAuditLog(destinationPath: string): Promise<number> {
    if (!isTauriEnvironment()) return 0;
    return await invoke<number>("export_audit_log", { destinationPath });
  },

  async recordAuditEvent(action: string, actor: string, details: Record<string, unknown>): Promise<AuditEvent | null> {
    if (!isTauriEnvironment()) return null;
    return await invoke<AuditEvent>("record_audit_event", { action, actor, details });
  },

  // Event Listeners
  async onLogStream(callback: (entry: LogEntry) => void): Promise<UnlistenFn> {
    if (!isTauriEnvironment()) return () => {};
    return await listen<LogEntry>("log-stream", (event) => callback(event.payload));
  },

  async onFlashProgress(callback: (progress: FlashProgress) => void): Promise<UnlistenFn> {
    if (!isTauriEnvironment()) return () => {};
    return await listen<FlashProgress>("flash-progress", (event) => callback(event.payload));
  },

  async onSerialData(callback: (chunk: string) => void): Promise<UnlistenFn> {
    if (!isTauriEnvironment()) return () => {};
    return await listen<string>("serial-data", (event) => callback(event.payload));
  },
};

