export type SimSpeed = 0.5 | 1 | 2 | 5;

export interface EdgeSimValue {
  edgeId: string;
  value: unknown;
  timestamp: number;
}

export interface NodeSimContext {
  nodeId: string;
  nodeType: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  state: Record<string, unknown>;
}

export interface SimulationState {
  isSimulating: boolean;
  isPaused: boolean;
  simSpeed: SimSpeed;
  tickCount: number;
  mockInputs: Record<string, unknown>;
  nodeSimValues: Record<string, unknown>;
  edgeSimValues: Record<string, EdgeSimValue>;
  activeEdgeIds: string[];
}
