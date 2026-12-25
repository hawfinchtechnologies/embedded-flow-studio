import React, { useState, useEffect } from "react";
import { ReactFlow, Background, Controls, type Node, type Edge } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { X, Boxes, ShieldAlert } from "lucide-react";
import { nodeTypes } from "./index";
import { useConfigStore } from "../../store/useConfigStore";
import type { FlowNode, FlowEdge, FlowNodeData } from "../../types/graph";

export const SubflowInspectorModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [subflowName, setSubflowName] = useState("");
  const [innerNodes, setInnerNodes] = useState<Node<FlowNodeData>[]>([]);
  const [innerEdges, setInnerEdges] = useState<Edge[]>([]);
  const theme = useConfigStore((s) => s.theme);

  useEffect(() => {
    const handler = (e: Event) => {
      const evt = e as CustomEvent<{
        id: string;
        name: string;
        nodes: FlowNode[];
        edges: FlowEdge[];
      }>;
      if (evt.detail) {
        setSubflowName(evt.detail.name);
        setInnerNodes(
          (evt.detail.nodes || []).map((n) => ({
            id: n.id,
            type: n.type,
            position: n.position || { x: 100, y: 100 },
            data: n.data,
          }))
        );
        setInnerEdges(
          (evt.detail.edges || []).map((edge) => ({
            id: edge.id,
            source: edge.source,
            sourceHandle: edge.sourceHandle,
            target: edge.target,
            targetHandle: edge.targetHandle,
            animated: edge.animated ?? true,
          }))
        );
        setIsOpen(true);
      }
    };

    window.addEventListener("open-subflow-inspector", handler);
    return () => window.removeEventListener("open-subflow-inspector", handler);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Subflow Inspector: ${subflowName}`}
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && setIsOpen(false)}
    >
      <div className="studio-modal-panel w-full max-w-5xl h-[640px]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-apple-purple/15 text-apple-purple border border-apple-purple/30">
              <Boxes size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-apple-text">{subflowName}</h2>
              <p className="text-[11px] text-apple-muted font-mono">
                Subflow Circuit Inspector • {innerNodes.length} internal nodes · {innerEdges.length}{" "}
                internal wires
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close subflow inspector"
            className="studio-icon-btn"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 relative bg-apple-bg overflow-hidden">
          <ReactFlow
            nodes={innerNodes}
            edges={innerEdges}
            nodeTypes={nodeTypes}
            colorMode={theme}
            fitView
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            className="touch-none"
          >
            <Background
              gap={18}
              size={1.25}
              color={theme === "light" ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.08)"}
            />
            <Controls className="!bg-apple-surface/95 !border-apple-border !rounded-xl !overflow-hidden !shadow-apple [&>button]:!bg-transparent [&>button]:!border-apple-border [&>button]:!text-apple-text hover:[&>button]:!bg-apple-cardHover" />
          </ReactFlow>

          <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-apple-surface/95 border border-apple-border text-[11px] text-apple-muted shadow-sm">
            <ShieldAlert size={12} className="text-apple-blue shrink-0" />
            <span>
              Read-only inspection view. Use &quot;Ungroup&quot; on the canvas node to edit internal
              nodes directly.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
