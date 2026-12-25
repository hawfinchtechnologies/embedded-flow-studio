import type { Node, Edge } from "@xyflow/react";
import type { FlowNodeData, FlowGraph } from "../types/graph";
import {
  getMqttTelemetryPreset,
  getEndToEndPipelinePreset,
  getJsonParserPipelinePreset,
  getSensorTelemetryPipelinePreset,
  getSmartSensorOledHubPreset,
  getIndustrialGatewayPreset,
} from "./flowDefaults";

export function toFlowGraph(
  nodes: Node<FlowNodeData>[],
  edges: Edge[],
  targetId: string,
  lockMeta?: {
    isLocked?: boolean;
    lockSalt?: string | null;
    lockHash?: string | null;
    editableFields?: string[];
  }
): FlowGraph {
  return {
    targetId,
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.type || "unknown",
      position: n.position,
      data: n.data,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle || undefined,
      target: e.target,
      targetHandle: e.targetHandle || undefined,
      animated: e.animated,
    })),
    isLocked: lockMeta?.isLocked,
    lockSalt: lockMeta?.lockSalt || undefined,
    lockHash: lockMeta?.lockHash || undefined,
    editableFields: lockMeta?.editableFields,
  };
}

export interface PresetActions {
  loadMqttTelemetryPreset: () => void;
  loadEndToEndPipelinePreset: () => void;
  loadJsonParserPipelinePreset: () => void;
  loadSensorTelemetryPipelinePreset: () => void;
  loadSmartSensorOledHubPreset: () => void;
  loadIndustrialGatewayPreset: () => void;
}

export function createPresetActions(
  set: (fn: (state: any) => any) => void,
  validateCurrentFlow: () => Promise<unknown>,
  scheduleAutoSave: () => void
): PresetActions {
  const loadPreset = (presetFn: () => { nodes: Node<FlowNodeData>[]; edges: Edge[] }) => {
    const { nodes, edges } = presetFn();
    set(() => ({ nodes, edges }));
    void validateCurrentFlow();
    scheduleAutoSave();
  };

  return {
    loadMqttTelemetryPreset: () => loadPreset(getMqttTelemetryPreset),
    loadEndToEndPipelinePreset: () => loadPreset(getEndToEndPipelinePreset),
    loadJsonParserPipelinePreset: () => loadPreset(getJsonParserPipelinePreset),
    loadSensorTelemetryPipelinePreset: () => loadPreset(getSensorTelemetryPipelinePreset),
    loadSmartSensorOledHubPreset: () => loadPreset(getSmartSensorOledHubPreset),
    loadIndustrialGatewayPreset: () => loadPreset(getIndustrialGatewayPreset),
  };
}
