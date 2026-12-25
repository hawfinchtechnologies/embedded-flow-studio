import type { Node, Edge } from "@xyflow/react";
import type { FlowGraph, FlowNode, FlowEdge, FlowNodeData } from "../../types/graph";
import type { SubflowSocket, PortDataType } from "../../types/graph";

let subflowSeq = 0;

function collectNodeIds(nodes: Array<{ id: string; data?: FlowNodeData }>, out: Set<string>): void {
  for (const n of nodes) {
    out.add(n.id);
    if (n.data?.subflowNodes?.length) collectNodeIds(n.data.subflowNodes, out);
  }
}

function inferPortType(
  nodeType?: string,
  handle?: string,
  dir?: "source" | "target"
): PortDataType {
  if (handle === "trigger" || handle === "clk") return "trigger";
  if (nodeType === "interval_timer" && dir === "source") return "trigger";
  if (nodeType === "adc_in" && dir === "source") return "analog";
  if (nodeType === "math_map" || nodeType === "signal_filter") return "analog";
  if (nodeType === "threshold" && dir === "target") return "analog";
  if (nodeType === "threshold" && dir === "source") return "digital";
  if (nodeType === "string_format" && dir === "source") return "string";
  if (nodeType === "json_extract" || nodeType === "uart_node") return "string";
  return "digital";
}

function normalizeLegacyHandle(
  rawHandle: string | undefined,
  prefix: "in" | "out",
  nodeType?: string
): string | undefined {
  if (!rawHandle) return undefined;
  if (prefix === "in" && rawHandle === "in") return undefined;
  if (prefix === "out" && rawHandle === "out" && nodeType !== "string_format") {
    return undefined;
  }
  return rawHandle;
}

export function resolveSubflowSocket(
  socketId: string | undefined,
  sockets: SubflowSocket[] | undefined,
  subNodes: FlowNode[],
  prefix: "in" | "out",
  fallbackId: string
): { nodeId: string; handleId?: string } {
  // 1. Exact metadata lookup in SubflowSocket array
  if (socketId && sockets?.length) {
    const meta = sockets.find((s) => s.id === socketId);
    if (meta?.nodeId) {
      return { nodeId: meta.nodeId, handleId: meta.handleId || undefined };
    }
  }

  // 2. Structured "::" delimiter (`in::<nodeId>::<handleId>` or `out::<nodeId>::<handleId>`)
  const structuredPrefix = `${prefix}::`;
  if (socketId?.startsWith(structuredPrefix)) {
    const rest = socketId.slice(structuredPrefix.length);
    const sepIdx = rest.indexOf("::");
    if (sepIdx !== -1) {
      const nodeId = rest.slice(0, sepIdx) || fallbackId;
      const handleId = rest.slice(sepIdx + 2) || undefined;
      return { nodeId, handleId };
    }
  }

  // 3. Backwards-compatible legacy `in_<nodeId>_<handle>` / `out_<nodeId>_<handle>` recovery
  //    using longest matching subNode.id prefix so underscored node IDs and handles survive
  const legacyPrefix = `${prefix}_`;
  if (socketId?.startsWith(legacyPrefix)) {
    const rest = socketId.slice(legacyPrefix.length);
    const sortedNodes = [...subNodes].sort((a, b) => b.id.length - a.id.length);
    for (const candidate of sortedNodes) {
      if (rest === candidate.id) {
        return { nodeId: candidate.id, handleId: undefined };
      }
      if (rest.startsWith(`${candidate.id}_`)) {
        const rawHandle = rest.slice(candidate.id.length + 1);
        return {
          nodeId: candidate.id,
          handleId: normalizeLegacyHandle(rawHandle, prefix, candidate.type),
        };
      }
    }
    const firstSep = rest.indexOf("_");
    if (firstSep !== -1) {
      const nodeId = rest.slice(0, firstSep) || fallbackId;
      const rawHandle = rest.slice(firstSep + 1);
      return { nodeId, handleId: normalizeLegacyHandle(rawHandle, prefix) };
    }
    return { nodeId: rest || fallbackId, handleId: undefined };
  }

  // 4. Fallback
  return { nodeId: fallbackId, handleId: undefined };
}

export function groupNodesIntoSubflow(
  nodes: Node<FlowNodeData>[],
  edges: Edge[],
  selectedIds: string[],
  subflowName: string
): { newNodes: Node<FlowNodeData>[]; newEdges: Edge[]; subflowId: string } {
  const selectedSet = new Set(selectedIds);
  const subNodes = nodes.filter((n) => selectedSet.has(n.id));
  if (subNodes.length < 2) {
    return { newNodes: nodes, newEdges: edges, subflowId: "" };
  }

  const subEdges = edges.filter((e) => selectedSet.has(e.source) && selectedSet.has(e.target));
  const inEdges = edges.filter((e) => !selectedSet.has(e.source) && selectedSet.has(e.target));
  const outEdges = edges.filter((e) => selectedSet.has(e.source) && !selectedSet.has(e.target));
  const otherEdges = edges.filter((e) => !selectedSet.has(e.source) && !selectedSet.has(e.target));

  const existingIds = new Set<string>();
  collectNodeIds(nodes, existingIds);
  const now = Date.now();
  let subflowId = `subflow_${now}_${++subflowSeq}`;
  while (existingIds.has(subflowId)) {
    subflowId = `subflow_${now}_${++subflowSeq}`;
  }

  // Build input sockets
  const inSockets: SubflowSocket[] = [];
  const inSocketMap = new Map<string, string>();
  const rewrittenInEdges: Edge[] = [];

  for (const e of inEdges) {
    const handlePart = e.targetHandle || "";
    const key = `${e.target}::${handlePart}`;
    let socketId = inSocketMap.get(key);
    if (!socketId) {
      socketId = `in::${key}`;
      inSocketMap.set(key, socketId);
      const targetNode = subNodes.find((n) => n.id === e.target);
      inSockets.push({
        id: socketId,
        label: `${targetNode?.data?.label || targetNode?.type || "In"} (${e.targetHandle || "in"})`,
        type: inferPortType(targetNode?.type, e.targetHandle ?? undefined, "target"),
        nodeId: e.target,
        handleId: e.targetHandle || undefined,
      });
    }
    rewrittenInEdges.push({
      ...e,
      target: subflowId,
      targetHandle: socketId,
    });
  }

  // Build output sockets
  const outSockets: SubflowSocket[] = [];
  const outSocketMap = new Map<string, string>();
  const rewrittenOutEdges: Edge[] = [];

  for (const e of outEdges) {
    const handlePart = e.sourceHandle || "";
    const key = `${e.source}::${handlePart}`;
    let socketId = outSocketMap.get(key);
    if (!socketId) {
      socketId = `out::${key}`;
      outSocketMap.set(key, socketId);
      const srcNode = subNodes.find((n) => n.id === e.source);
      outSockets.push({
        id: socketId,
        label: `${srcNode?.data?.label || srcNode?.type || "Out"} (${e.sourceHandle || "out"})`,
        type: inferPortType(srcNode?.type, e.sourceHandle ?? undefined, "source"),
        nodeId: e.source,
        handleId: e.sourceHandle || undefined,
      });
    }
    rewrittenOutEdges.push({
      ...e,
      source: subflowId,
      sourceHandle: socketId,
    });
  }

  // Centroid
  const avgX = subNodes.reduce((acc, n) => acc + n.position.x, 0) / subNodes.length;
  const avgY = subNodes.reduce((acc, n) => acc + n.position.y, 0) / subNodes.length;

  const subflowNode: Node<FlowNodeData> = {
    id: subflowId,
    type: "subflow",
    position: { x: Math.round(avgX), y: Math.round(avgY) },
    data: {
      label: subflowName || "Subflow Circuit",
      subflowName: subflowName || "Subflow Circuit",
      subflowNodes: subNodes.map((n) => ({
        id: n.id,
        type: n.type || "unknown",
        position: n.position,
        data: n.data,
      })),
      subflowEdges: subEdges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle || undefined,
        target: e.target,
        targetHandle: e.targetHandle || undefined,
        animated: e.animated,
      })),
      subflowInputs: inSockets,
      subflowOutputs: outSockets,
    },
  };

  const newNodes = [...nodes.filter((n) => !selectedSet.has(n.id)), subflowNode];
  const newEdges = [...otherEdges, ...rewrittenInEdges, ...rewrittenOutEdges];

  return { newNodes, newEdges, subflowId };
}

export function ungroupSubflow(
  nodes: Node<FlowNodeData>[],
  edges: Edge[],
  subflowId: string
): { newNodes: Node<FlowNodeData>[]; newEdges: Edge[] } {
  const subflowNode = nodes.find((n) => n.id === subflowId);
  if (!subflowNode || !subflowNode.data.subflowNodes) {
    return { newNodes: nodes, newEdges: edges };
  }

  const subNodes = subflowNode.data.subflowNodes;
  const restoredNodes: Node<FlowNodeData>[] = subNodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: n.position || { x: subflowNode.position.x, y: subflowNode.position.y },
    data: n.data,
  }));

  const restoredEdges: Edge[] = (subflowNode.data.subflowEdges || []).map((e) => ({
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle,
    target: e.target,
    targetHandle: e.targetHandle,
    animated: e.animated ?? true,
  }));

  // Rewire boundary edges
  const rewiredEdges: Edge[] = edges.map((e) => {
    let next: Edge = e;
    if (next.target === subflowId) {
      const resolved = resolveSubflowSocket(
        next.targetHandle ?? undefined,
        subflowNode.data.subflowInputs,
        subNodes,
        "in",
        next.target
      );
      next = { ...next, target: resolved.nodeId, targetHandle: resolved.handleId };
    }
    if (next.source === subflowId) {
      const resolved = resolveSubflowSocket(
        next.sourceHandle ?? undefined,
        subflowNode.data.subflowOutputs,
        subNodes,
        "out",
        next.source
      );
      next = { ...next, source: resolved.nodeId, sourceHandle: resolved.handleId };
    }
    return next;
  });

  const newNodes = [...nodes.filter((n) => n.id !== subflowId), ...restoredNodes];
  const newEdges = [...rewiredEdges, ...restoredEdges];

  return { newNodes, newEdges };
}

export function flattenGraphWithSubflows(graph: FlowGraph): FlowGraph {
  const hasSubflow = (nodes: FlowNode[]) =>
    nodes.some((n) => n.type === "subflow" && Boolean(n.data?.subflowNodes?.length));

  if (!hasSubflow(graph.nodes)) return graph;

  let currentNodes: FlowNode[] = [...graph.nodes];
  let currentEdges: FlowEdge[] = [...graph.edges];
  const MAX_DEPTH = 16;

  for (let depth = 0; depth < MAX_DEPTH && hasSubflow(currentNodes); depth++) {
    const nextNodes: FlowNode[] = [];
    let nextEdges: FlowEdge[] = [...currentEdges];

    for (const node of currentNodes) {
      if (node.type === "subflow" && node.data?.subflowNodes?.length) {
        const subNodes = node.data.subflowNodes;
        const subEdges = node.data.subflowEdges || [];

        nextNodes.push(...subNodes);
        nextEdges.push(...subEdges);

        nextEdges = nextEdges.map((e) => {
          let updated: FlowEdge = e;
          if (updated.target === node.id) {
            const resolved = resolveSubflowSocket(
              updated.targetHandle,
              node.data.subflowInputs,
              subNodes,
              "in",
              updated.target
            );
            updated = { ...updated, target: resolved.nodeId, targetHandle: resolved.handleId };
          }
          if (updated.source === node.id) {
            const resolved = resolveSubflowSocket(
              updated.sourceHandle,
              node.data.subflowOutputs,
              subNodes,
              "out",
              updated.source
            );
            updated = { ...updated, source: resolved.nodeId, sourceHandle: resolved.handleId };
          }
          return updated;
        });
      } else {
        nextNodes.push(node);
      }
    }

    currentNodes = nextNodes;
    currentEdges = nextEdges;
  }

  return {
    ...graph,
    nodes: currentNodes,
    edges: currentEdges,
  };
}
