import React, { useEffect, useCallback, useRef } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Boxes, Lock } from "lucide-react";
import { nodeTypes } from "../nodes";
import { groupNodesIntoSubflow } from "../nodes/subflowUtils";
import { useFlowStore } from "../../store/useFlowStore";
import { useConfigStore } from "../../store/useConfigStore";
import { useSimulationStore } from "../../store/useSimulationStore";
import { useDialogStore } from "../../store/useDialogStore";
import { SimulationController } from "../simulation/SimulationController";
import { CanvasUtilityBar } from "./CanvasUtilityBar";

interface FlowCanvasProps {
  onOpenLock?: () => void;
}

const FIT_VIEW_OPTIONS = { padding: 0.24 };

function formatSimEdgeLabel(entry: unknown): string | undefined {
  if (entry === undefined || entry === null) return undefined;
  const raw =
    typeof entry === "object" && "value" in entry
      ? (entry as { value: unknown }).value
      : entry;
  if (raw === undefined || raw === null) return undefined;

  let text: string;
  if (typeof raw === "number") {
    text = String(Math.round(raw * 100) / 100);
  } else if (typeof raw === "string") {
    text = raw;
  } else if (typeof raw === "boolean") {
    text = String(raw);
  } else {
    text = JSON.stringify(raw);
  }

  return text.length > 16 ? `${text.slice(0, 14)}...` : text;
}

const FlowCanvasInner: React.FC<FlowCanvasProps> = ({ onOpenLock }) => {
  const nodes = useFlowStore((s) => s.nodes);
  const edges = useFlowStore((s) => s.edges);
  const onNodesChange = useFlowStore((s) => s.onNodesChange);
  const onEdgesChange = useFlowStore((s) => s.onEdgesChange);
  const onConnect = useFlowStore((s) => s.onConnect);
  const addNode = useFlowStore((s) => s.addNode);
  const validateCurrentFlow = useFlowStore((s) => s.validateCurrentFlow);
  const theme = useConfigStore((s) => s.theme);
  const isLocked = useFlowStore((s) => s.isLocked);
  const promptDialog = useDialogStore((s) => s.promptDialog);
  const showToast = useDialogStore((s) => s.showToast);

  const isSimulating = useSimulationStore((s) => s.isSimulating);
  const activeEdgeIds = useSimulationStore((s) => s.activeEdgeIds);
  const edgeSimValues = useSimulationStore((s) => s.edgeSimValues);

  const { screenToFlowPosition, fitView } = useReactFlow();
  const fitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (fitTimerRef.current) clearTimeout(fitTimerRef.current);
    };
  }, []);

  const handlePresetLoaded = useCallback(() => {
    if (fitTimerRef.current) clearTimeout(fitTimerRef.current);
    fitTimerRef.current = setTimeout(() => {
      fitTimerRef.current = null;
      void fitView({ padding: 0.24, duration: 200 });
    }, 60);
  }, [fitView]);

  const styledEdges = edges.map((edge) => {
    const isActive = isSimulating && activeEdgeIds.includes(edge.id);
    const simLabel = isSimulating ? formatSimEdgeLabel(edgeSimValues[edge.id]) : undefined;
    if (!isActive && simLabel === undefined) return edge;
    return {
      ...edge,
      animated: isActive || edge.animated,
      style: {
        ...edge.style,
        stroke: isActive ? "rgb(var(--apple-green))" : edge.style?.stroke,
        strokeWidth: isActive ? 2.5 : edge.style?.strokeWidth,
      },
      label: simLabel !== undefined ? simLabel : edge.label,
      labelStyle:
        simLabel !== undefined
          ? { fill: "rgb(var(--apple-green))", fontWeight: 700, fontSize: 11 }
          : edge.labelStyle,
      labelBgStyle:
        simLabel !== undefined
          ? { fill: "rgb(var(--apple-surface))", fillOpacity: 0.92 }
          : edge.labelBgStyle,
    };
  });

  const selectedNodes = nodes.filter((n) => n.selected);

  const handleGroupSelected = async () => {
    if (selectedNodes.length < 2) return;
    const name = await promptDialog({
      title: "Create Subflow",
      message: "Enter a name for this composite subflow circuit:",
      defaultValue: "Composite Subflow",
      placeholder: "Composite Subflow",
      confirmLabel: "Group Nodes",
    });
    if (!name) return;
    const selectedIds = selectedNodes.map((n) => n.id);
    const { newNodes, newEdges } = groupNodesIntoSubflow(nodes, edges, selectedIds, name);
    useFlowStore.setState({ nodes: newNodes, edges: newEdges });
    void validateCurrentFlow();
    showToast(`Grouped ${selectedNodes.length} nodes into "${name}".`, "success");
  };

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (isLocked) return;
      if (e.dataTransfer.types.includes("application/efs-node-type")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    },
    [isLocked]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (isLocked) return;
      const nodeType = e.dataTransfer.getData("application/efs-node-type");
      if (!nodeType) return;
      e.preventDefault();
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      addNode(nodeType, position);
    },
    [isLocked, screenToFlowPosition, addNode]
  );

  useEffect(() => {
    validateCurrentFlow();
  }, [validateCurrentFlow]);

  return (
    <div
      className="w-full h-full relative bg-apple-bg"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {isLocked && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-apple-surface/95 border border-apple-amber/40 text-apple-amber text-xs shadow-apple">
          <Lock size={13} className="shrink-0" />
          <span className="font-semibold whitespace-nowrap">Flow Locked (Parameter Mode)</span>
          <span className="text-apple-muted hidden sm:inline">Structural wiring is protected.</span>
          {onOpenLock && (
            <button
              type="button"
              onClick={onOpenLock}
              className="ml-1 px-2 py-0.5 rounded-md bg-apple-amber/15 hover:bg-apple-amber/25 border border-apple-amber/30 text-apple-amber text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Unlock
            </button>
          )}
        </div>
      )}

      {selectedNodes.length >= 2 && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-xl bg-apple-surface border border-apple-purple/50 shadow-apple text-xs">
          <div className="flex items-center gap-1.5 text-apple-purple font-medium whitespace-nowrap">
            <Boxes size={14} />
            <span>{selectedNodes.length} nodes selected</span>
          </div>
          <div className="h-4 w-px bg-apple-border" />
          <button
            type="button"
            onClick={() => void handleGroupSelected()}
            className="px-3 py-1 rounded-lg bg-apple-purple hover:bg-apple-purple/90 text-white font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Group into Subflow
          </button>
        </div>
      )}

      <CanvasUtilityBar
        nodeCount={nodes.length}
        edgeCount={edges.length}
        isLocked={isLocked}
        onPresetLoaded={handlePresetLoaded}
      />

      <ReactFlow
        nodes={nodes}
        edges={styledEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        colorMode={theme}
        nodesDraggable={!isLocked}
        nodesConnectable={!isLocked}
        deleteKeyCode={isLocked ? null : "Delete"}
        className="touch-none"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1.25}
          color={theme === "light" ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.08)"}
        />
        <Controls
          className="!bg-apple-surface/95 !border-apple-border !rounded-xl !overflow-hidden !shadow-apple [&>button]:!bg-transparent [&>button]:!border-apple-border [&>button]:!text-apple-text hover:[&>button]:!bg-apple-cardHover"
        />
        <MiniMap
          style={{ width: 132, height: 84 }}
          nodeStrokeWidth={3}
          zoomable
          pannable
          maskColor={theme === "light" ? "rgba(15, 23, 42, 0.08)" : "rgba(0, 0, 0, 0.45)"}
          className="!bg-apple-surface/95 !border-apple-border !rounded-xl !overflow-hidden !shadow-apple"
          nodeColor={(n) => {
            if (n.type === "gpio_in" || n.type === "gpio_out" || n.type === "i2c_sensor" || n.type === "oled_display" || n.type === "uart_node") return "rgb(var(--apple-blue))";
            if (n.type === "pwm_out" || n.type === "adc_in" || n.type === "modbus_rtu") return "rgb(var(--apple-amber))";
            if (n.type === "debounce" || n.type === "interval_timer" || n.type === "logic_gate" || n.type === "latch" || n.type === "counter" || n.type === "custom_code" || n.type === "signal_filter" || n.type === "rate_limiter" || n.type === "json_extract" || n.type === "math_map" || n.type === "threshold" || n.type === "rtos_task") return "rgb(var(--apple-purple))";
            if (n.type === "mqtt_pub" || n.type === "mqtt_sub" || n.type === "string_format" || n.type === "ble_notify" || n.type === "ota_update" || n.type === "mqtt_tls" || n.type === "proc_stats") return "rgb(var(--apple-green))";
            if (n.type === "wifi" || n.type === "lora_p2p" || n.type === "modbus_tcp") return "rgb(var(--apple-teal))";
            return "rgb(var(--apple-muted))";
          }}
        />
      </ReactFlow>

      <SimulationController />
    </div>
  );
};

export const FlowCanvas: React.FC<FlowCanvasProps> = (props) => (
  <ReactFlowProvider>
    <FlowCanvasInner {...props} />
  </ReactFlowProvider>
);
