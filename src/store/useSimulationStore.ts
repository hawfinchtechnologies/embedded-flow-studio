import { create } from "zustand";
import type { SimSpeed, EdgeSimValue } from "../types/simulation";
import { executeSimulationTick } from "../components/simulation/nodeSimulators";
import { useFlowStore } from "./useFlowStore";

interface SimulationStore {
  isSimulating: boolean;
  isPaused: boolean;
  simSpeed: SimSpeed;
  tickCount: number;
  mockInputs: Record<string, Record<string, unknown>>;
  nodeSimValues: Record<string, Record<string, unknown>>;
  edgeSimValues: Record<string, EdgeSimValue>;
  activeEdgeIds: string[];
  startSimulation: () => void;
  stopSimulation: () => void;
  togglePause: () => void;
  setSimSpeed: (speed: SimSpeed) => void;
  setMockInput: (nodeId: string, key: string, value: unknown) => void;
  stepTick: () => void;
  resetSimulation: () => void;
}

let simTimer: ReturnType<typeof setInterval> | null = null;

const restartTimer = (get: () => SimulationStore) => {
  if (simTimer) clearInterval(simTimer);
  const { isSimulating, isPaused, simSpeed } = get();
  if (isSimulating && !isPaused) {
    const interval = Math.max(100, Math.round(1000 / simSpeed));
    simTimer = setInterval(() => {
      get().stepTick();
    }, interval);
  }
};

export const useSimulationStore = create<SimulationStore>((set, get) => ({
  isSimulating: false,
  isPaused: false,
  simSpeed: 1,
  tickCount: 0,
  mockInputs: {},
  nodeSimValues: {},
  edgeSimValues: {},
  activeEdgeIds: [],

  startSimulation: () => {
    set((s) => ({ ...s, isSimulating: true, isPaused: false }));
    get().stepTick();
    restartTimer(get);
  },

  stopSimulation: () => {
    if (simTimer) {
      clearInterval(simTimer);
      simTimer = null;
    }
    set((s) => ({
      ...s,
      isSimulating: false,
      isPaused: false,
      tickCount: 0,
      nodeSimValues: {},
      edgeSimValues: {},
      activeEdgeIds: [],
    }));
  },

  togglePause: () => {
    const nextPaused = !get().isPaused;
    set((s) => ({ ...s, isPaused: nextPaused }));
    restartTimer(get);
  },

  setSimSpeed: (speed: SimSpeed) => {
    set((s) => ({ ...s, simSpeed: speed }));
    restartTimer(get);
  },

  setMockInput: (nodeId: string, key: string, value: unknown) => {
    set((s) => ({
      mockInputs: {
        ...s.mockInputs,
        [nodeId]: {
          ...(s.mockInputs[nodeId] || {}),
          [key]: value,
        },
      },
    }));
    get().stepTick();
  },

  stepTick: () => {
    const flowState = useFlowStore.getState();
    const { mockInputs, nodeSimValues, tickCount } = get();

    const result = executeSimulationTick({
      nodes: flowState.nodes.map((n) => ({
        id: n.id,
        type: n.type || "unknown",
        position: n.position,
        data: n.data,
      })),
      edges: flowState.edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle || undefined,
        target: e.target,
        targetHandle: e.targetHandle || undefined,
        animated: e.animated,
      })),
      mockInputs,
      prevNodeValues: nodeSimValues,
      tickCount,
      targetId: flowState.selectedTargetId,
    });

    set((s) => ({
      nodeSimValues: result.nodeValues,
      edgeSimValues: result.edgeValues,
      activeEdgeIds: result.activeEdgeIds,
      tickCount: s.tickCount + 1,
    }));
  },

  resetSimulation: () => {
    set((s) => ({
      ...s,
      tickCount: 0,
      nodeSimValues: {},
      edgeSimValues: {},
      activeEdgeIds: [],
      mockInputs: {},
    }));
    get().stepTick();
  },
}));
