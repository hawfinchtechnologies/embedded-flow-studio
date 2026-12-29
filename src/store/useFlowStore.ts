import { create } from "zustand";
import {
  type Node, type Edge, type OnNodesChange, type OnEdgesChange, type OnConnect,
  applyNodeChanges, applyEdgeChanges, addEdge,
} from "@xyflow/react";
import type { TargetDefinition, CapabilityDefinition } from "../types/device";
import type { ValidationReport, FlashProgress, FlowNodeData } from "../types/graph";
import { isTauriEnvironment, TauriApi } from "../services/tauri";
import { generateFirmware } from "../services/codegen";
import { INITIAL_NODES, INITIAL_EDGES, createDefaultNodeData } from "./flowDefaults";
import { reconcileNodesForTarget } from "./targetDefaults";
import { toFlowGraph, createPresetActions, type PresetActions } from "./flowStoreActions";
import { useDialogStore } from "./useDialogStore";
import { validateFlashTargetSelection } from "./flashValidation";

const DEFAULT_EDITABLE_FIELDS = [
  "ssid", "password", "topic", "threshold", "intervalMs", "pollIntervalMs", "serverIp", "broker", "port", "mqttUsername", "mqttPassword"
];

async function hashPin(salt: string, pin: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(salt + pin);
  const hashBuf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function generateSalt(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface FlowState extends PresetActions {
  nodes: Node<FlowNodeData>[];
  edges: Edge[];
  selectedTargetId: string;
  targetHighlightNonce: number;
  targets: TargetDefinition[];
  capabilities: CapabilityDefinition[];
  validationReport: ValidationReport | null;
  flashProgress: FlashProgress | null;
  isFlashing: boolean;
  isSaving: boolean;
  activeFilePath: string | null;
  recentFiles: string[];
  // RBAC Flow Locking
  isLocked: boolean;
  lockSalt: string | null;
  lockHash: string | null;
  editableFields: string[];
  lockFlow: (pin: string, editableFields?: string[]) => Promise<void>;
  unlockFlow: (pin: string) => Promise<boolean>;
  initTargets: () => Promise<void>;
  setSelectedTargetId: (id: string) => void;
  requestTargetSelectionHighlight: () => void;
  onNodesChange: OnNodesChange<Node<FlowNodeData>>;
  onEdgesChange: OnEdgesChange;
  onConnect: OnConnect;
  addNode: (type: string, position: { x: number; y: number }) => void;
  updateNodeData: (id: string, partial: Partial<FlowNodeData>) => void;
  deleteNode: (id: string) => void;
  validateCurrentFlow: () => Promise<ValidationReport>;
  createNewFlow: () => void;
  saveFlow: (filePath?: string) => Promise<string>;
  saveAsFlowDialog: () => Promise<string | null>;
  openFlowDialog: () => Promise<boolean>;
  restoreWorkspace: () => Promise<boolean>;
  loadFlowFromFile: (filePath: string) => Promise<boolean>;
  startFlashing: (portPath: string, baudRate: number, eraseAll: boolean) => Promise<void>;
}

let autoSaveTimeout: ReturnType<typeof setTimeout> | null = null;
const scheduleAutoSave = () => {
  if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
  autoSaveTimeout = setTimeout(() => {
    const { activeFilePath } = useFlowStore.getState();
    useFlowStore.getState().saveFlow(activeFilePath || undefined);
  }, 1000);
};

export const useFlowStore = create<FlowState>((set, get) => ({
  nodes: INITIAL_NODES,
  edges: INITIAL_EDGES,
  selectedTargetId: "",
  targetHighlightNonce: 0,
  targets: [],
  capabilities: [],
  validationReport: null,
  flashProgress: null,
  isFlashing: false,
  isSaving: false,
  activeFilePath: null,
  recentFiles: [],
  isLocked: false,
  lockSalt: null,
  lockHash: null,
  editableFields: DEFAULT_EDITABLE_FIELDS,

  initTargets: async () => {
    try {
      const [targets, capabilities] = await Promise.all([
        TauriApi.listTargets(),
        TauriApi.listCapabilities(),
      ]);
      set({ targets, capabilities });
    } catch {
      // Ignored in non-tauri
    }
  },

  requestTargetSelectionHighlight: () => {
    set((s) => ({ targetHighlightNonce: s.targetHighlightNonce + 1 }));
  },

  setSelectedTargetId: (selectedTargetId) => {
    const clearNonce = selectedTargetId ? { targetHighlightNonce: 0 } : {};
    if (!get().isLocked && selectedTargetId) {
      const reconciled = reconcileNodesForTarget(get().nodes, selectedTargetId);
      set(reconciled !== get().nodes ? { selectedTargetId, nodes: reconciled, ...clearNonce } : { selectedTargetId, ...clearNonce });
    } else {
      set({ selectedTargetId, ...clearNonce });
    }
    get().validateCurrentFlow();
  },

  onNodesChange: (changes) => {
    const isLocked = get().isLocked;
    const filtered = isLocked ? changes.filter((c) => c.type !== "remove") : changes;
    set({ nodes: applyNodeChanges(filtered, get().nodes) });
    scheduleAutoSave();
  },

  onEdgesChange: (changes) => {
    const isLocked = get().isLocked;
    const filtered = isLocked ? changes.filter((c) => c.type !== "remove") : changes;
    set({ edges: applyEdgeChanges(filtered, get().edges) });
    scheduleAutoSave();
  },

  onConnect: (connection) => {
    if (get().isLocked) return;
    set({ edges: addEdge({ ...connection, animated: true }, get().edges) });
    get().validateCurrentFlow();
    scheduleAutoSave();
  },

  addNode: (type, position) => {
    if (get().isLocked) return;
    const id = `node_${type}_${Date.now()}`;
    const defaultData = createDefaultNodeData(type, get().selectedTargetId);
    const newNode: Node<FlowNodeData> = { id, type, position, data: defaultData };
    set({ nodes: [...get().nodes, newNode] });
    get().validateCurrentFlow();
    scheduleAutoSave();
  },

  updateNodeData: (id, partial) => {
    const { isLocked, editableFields, nodes } = get();
    const effectivePartial = isLocked
      ? Object.fromEntries(Object.entries(partial).filter(([k]) => editableFields.includes(k)))
      : partial;
    if (isLocked && Object.keys(effectivePartial).length === 0) return;
    set({
      nodes: nodes.map((node) =>
        node.id === id ? { ...node, data: { ...node.data, ...effectivePartial } } : node
      ),
    });
    get().validateCurrentFlow();
    scheduleAutoSave();
  },

  deleteNode: (id) => {
    if (get().isLocked) return;
    set({
      nodes: get().nodes.filter((n) => n.id !== id),
      edges: get().edges.filter((e) => e.source !== id && e.target !== id),
    });
    get().validateCurrentFlow();
    scheduleAutoSave();
  },

  validateCurrentFlow: async () => {
    const { nodes, edges, selectedTargetId, isLocked, lockSalt, lockHash, editableFields } = get();
    const flowGraph = toFlowGraph(nodes, edges, selectedTargetId, { isLocked, lockSalt, lockHash, editableFields });
    try {
      const report = await TauriApi.validateFlow(flowGraph);
      set({ validationReport: report });
      return report;
    } catch {
      return { isValid: false, errorCount: 0, warningCount: 0, diagnostics: [] };
    }
  },

  createNewFlow: () => {
    set({ nodes: [], edges: [], selectedTargetId: "", targetHighlightNonce: 0, activeFilePath: null, validationReport: null, isLocked: false, lockSalt: null, lockHash: null });
    scheduleAutoSave();
  },

  saveFlow: async (filePath) => {
    const target = filePath || get().activeFilePath;
    const { nodes, edges, selectedTargetId, isLocked, lockSalt, lockHash, editableFields } = get();
    set({ isSaving: true });
    try {
      const flowGraph = toFlowGraph(nodes, edges, selectedTargetId, { isLocked, lockSalt, lockHash, editableFields });
      const path = await TauriApi.saveFlow(flowGraph, target || undefined);
      set({ isSaving: false });
      return path;
    } catch (err) {
      set({ isSaving: false });
      throw err;
    }
  },

  lockFlow: async (pin: string, customFields?: string[]) => {
    const salt = generateSalt();
    const hash = await hashPin(salt, pin);
    const fields = customFields && customFields.length > 0 ? customFields : DEFAULT_EDITABLE_FIELDS;
    set({ isLocked: true, lockSalt: salt, lockHash: hash, editableFields: fields });
    await TauriApi.recordAuditEvent("lock_change", "operator", { action: "locked", editableFields: fields });
    await get().saveFlow();
  },

  unlockFlow: async (pin: string) => {
    const { lockSalt, lockHash } = get();
    if (!lockSalt || !lockHash) {
      set({ isLocked: false, lockSalt: null, lockHash: null });
      return true;
    }
    const computed = await hashPin(lockSalt, pin);
    if (computed === lockHash) {
      set({ isLocked: false, lockSalt: null, lockHash: null });
      await TauriApi.recordAuditEvent("lock_change", "operator", { action: "unlocked" });
      await get().saveFlow();
      return true;
    }
    return false;
  },

  saveAsFlowDialog: async () => {
    const { activeFilePath } = get();
    const defaultName = activeFilePath ? activeFilePath.split("/").pop() : "FlowProject.eflow";
    const chosenPath = await TauriApi.pickSaveFlowFile(defaultName);
    if (!chosenPath) return null;
    await get().saveFlow(chosenPath);
    set((s) => ({
      activeFilePath: chosenPath,
      recentFiles: [chosenPath, ...s.recentFiles.filter((p) => p !== chosenPath)].slice(0, 8),
    }));
    return chosenPath;
  },

  openFlowDialog: async () => {
    const chosenPath = await TauriApi.pickOpenFlowFile();
    if (!chosenPath) return false;
    return await get().loadFlowFromFile(chosenPath);
  },

  restoreWorkspace: async () => {
    try {
      const restored = await TauriApi.loadFlow();
      if (restored?.nodes?.length) {
        set({
          nodes: restored.nodes.map((n) => ({ id: n.id, type: n.type, position: n.position || { x: 100, y: 100 }, data: n.data })),
          edges: restored.edges.map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle, target: e.target, targetHandle: e.targetHandle, animated: e.animated ?? true })),
          selectedTargetId: restored.targetId || "",
          isLocked: restored.isLocked ?? false,
          lockSalt: restored.lockSalt ?? null,
          lockHash: restored.lockHash ?? null,
          editableFields: restored.editableFields ?? DEFAULT_EDITABLE_FIELDS,
        });
        get().validateCurrentFlow();
        return true;
      }
    } catch (e) {
      console.warn("Failed restoring flow workspace:", e);
    }
    return false;
  },

  loadFlowFromFile: async (filePath) => {
    try {
      const restored = await TauriApi.loadFlow(filePath);
      if (restored?.nodes) {
        set((s) => ({
          nodes: restored.nodes.map((n) => ({ id: n.id, type: n.type, position: n.position || { x: 100, y: 100 }, data: n.data })),
          edges: restored.edges.map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle, target: e.target, targetHandle: e.targetHandle, animated: e.animated ?? true })),
          selectedTargetId: restored.targetId || "",
          activeFilePath: filePath,
          recentFiles: [filePath, ...s.recentFiles.filter((p) => p !== filePath)].slice(0, 8),
          isLocked: restored.isLocked ?? false,
          lockSalt: restored.lockSalt ?? null,
          lockHash: restored.lockHash ?? null,
          editableFields: restored.editableFields ?? DEFAULT_EDITABLE_FIELDS,
        }));
        get().validateCurrentFlow();
        return true;
      }
    } catch (e) {
      console.error("Failed loading flow file:", e);
    }
    return false;
  },

  ...createPresetActions(set, () => get().validateCurrentFlow(), scheduleAutoSave),

  startFlashing: async (portPath, baudRate, eraseAll) => {
    const { selectedTargetId, targets, nodes, edges } = get();
    const failFlash = (step: string, msg: string, highlightTarget = false): never => {
      set((s) => ({
        isFlashing: false,
        targetHighlightNonce: highlightTarget ? s.targetHighlightNonce + 1 : s.targetHighlightNonce,
        flashProgress: { percentage: 0, step, detail: msg, isComplete: true, error: msg },
      }));
      useDialogStore.getState().showToast(msg, "error", 6000);
      throw new Error(msg);
    };

    const targetCheck = validateFlashTargetSelection(selectedTargetId, targets);
    if (!targetCheck.ok) failFlash("BOARD_REQUIRED", targetCheck.message, true);
    const trimmedPort = portPath.trim();
    if (!trimmedPort) failFlash("PORT_REQUIRED", "No hardware serial port selected. Please connect and select a device before flashing.");

    const report = await get().validateCurrentFlow();
    if (!report.isValid) {
      const firstErr = report.diagnostics.find((d) => d.severity === "ERROR")?.message;
      failFlash("VALIDATION_ERROR", firstErr || `Flow validation failed with ${report.errorCount} error(s). Resolve errors before flashing.`);
    }

    set({ isFlashing: true, flashProgress: { percentage: 0, step: "INIT", detail: "Connecting...", isComplete: false } });
    try {
      const code = generateFirmware(toFlowGraph(nodes, edges, selectedTargetId));
      await TauriApi.flashFlow({
        portPath: trimmedPort,
        targetId: selectedTargetId,
        baudRate,
        eraseAll,
        sourceCode: code.sourceCode,
        files: code.files.map((f) => ({ path: f.path, content: f.content })),
      });
      if (!isTauriEnvironment()) set({ isFlashing: false });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const alreadyToasted = get().flashProgress?.error === errMsg;
      set({ isFlashing: false, flashProgress: { percentage: 0, step: "ERROR", detail: `Flashing failed: ${errMsg}`, isComplete: true, error: errMsg } });
      if (!alreadyToasted) useDialogStore.getState().showToast(`Flashing failed: ${errMsg}`, "error", 7000);
      throw err;
    }
  },
}));
