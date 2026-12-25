import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Boxes, Eye, Ungroup } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { useDialogStore } from "../../store/useDialogStore";
import type { FlowNodeData } from "../../types/graph";
import { ungroupSubflow } from "./subflowUtils";

export const SubflowNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const nodes = useFlowStore((s) => s.nodes);
  const edges = useFlowStore((s) => s.edges);
  const validateCurrentFlow = useFlowStore((s) => s.validateCurrentFlow);
  const confirmDialog = useDialogStore((s) => s.confirmDialog);
  const showToast = useDialogStore((s) => s.showToast);

  const subNodes = nodeData.subflowNodes || [];
  const subEdges = nodeData.subflowEdges || [];
  const inputs = nodeData.subflowInputs || [];
  const outputs = nodeData.subflowOutputs || [];

  const handleUngroup = async () => {
    const label = nodeData.subflowName || "Subflow";
    const ok = await confirmDialog({
      title: "Ungroup Subflow",
      message: `Expand "${label}" back into individual canvas nodes?`,
      confirmLabel: "Ungroup",
    });
    if (!ok) return;
    const { newNodes, newEdges } = ungroupSubflow(nodes, edges, id);
    useFlowStore.setState({ nodes: newNodes, edges: newEdges });
    void validateCurrentFlow();
    showToast(`Ungrouped "${label}" into canvas nodes.`, "info");
  };

  const handleInspect = () => {
    window.dispatchEvent(
      new CustomEvent("open-subflow-inspector", {
        detail: {
          id,
          name: nodeData.subflowName || nodeData.label || "Subflow Circuit",
          nodes: subNodes,
          edges: subEdges,
        },
      })
    );
  };

  return (
    <BaseNode
      id={id}
      title={nodeData.subflowName || nodeData.label || "Subflow Circuit"}
      subtitle={`${subNodes.length} nodes · ${subEdges.length} wires`}
      category="logic"
      icon={<Boxes size={14} className="text-apple-purple" />}
    >
      {inputs.map((socket, idx) => {
        const topPct = ((idx + 1) / (inputs.length + 1)) * 100;
        return (
          <TypedHandle
            key={socket.id}
            type="target"
            position={Position.Left}
            id={socket.id}
            dataType={socket.type}
            label={socket.label}
            style={{ top: `${topPct}%` }}
          />
        );
      })}

      {outputs.map((socket, idx) => {
        const topPct = ((idx + 1) / (outputs.length + 1)) * 100;
        return (
          <TypedHandle
            key={socket.id}
            type="source"
            position={Position.Right}
            id={socket.id}
            dataType={socket.type}
            label={socket.label}
            style={{ top: `${topPct}%` }}
          />
        );
      })}

      <div className="space-y-2 text-xs">
        <div className="p-2 rounded-lg bg-apple-bg border border-apple-border space-y-1">
          <span className="text-[10px] text-apple-muted font-semibold uppercase tracking-wider block">
            Contains:
          </span>
          <div className="flex flex-wrap gap-1">
            {subNodes.slice(0, 4).map((n) => (
              <span
                key={n.id}
                className="px-1.5 py-0.5 rounded bg-apple-card border border-apple-border text-[10px] font-mono text-apple-text"
              >
                {n.data?.label || n.type}
              </span>
            ))}
            {subNodes.length > 4 && (
              <span className="px-1.5 py-0.5 rounded bg-apple-card border border-apple-border text-[10px] text-apple-muted">
                +{subNodes.length - 4} more
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={handleInspect}
            className="studio-btn-secondary flex-1 py-1 text-[11px]"
            title="Inspect inner subflow circuit"
          >
            <Eye size={12} />
            <span>Inspect</span>
          </button>
          <button
            type="button"
            onClick={() => void handleUngroup()}
            className="studio-btn-secondary flex-1 py-1 text-[11px] hover:text-apple-amber"
            title="Expand back into individual root canvas nodes"
          >
            <Ungroup size={12} />
            <span>Ungroup</span>
          </button>
        </div>
      </div>
    </BaseNode>
  );
};
