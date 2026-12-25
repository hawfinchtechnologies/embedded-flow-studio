import type { FlowGraph, FlowNode, FlowEdge } from "../../types/graph";

export type DiffChangeType = "ADDED" | "REMOVED" | "MODIFIED";

export interface NodeDiff {
  id: string;
  type: string;
  label: string;
  change: DiffChangeType;
  details?: string;
}

export interface EdgeDiff {
  id: string;
  source: string;
  target: string;
  change: DiffChangeType;
}

export interface FlowDiffReport {
  nodesAdded: NodeDiff[];
  nodesRemoved: NodeDiff[];
  nodesModified: NodeDiff[];
  edgesAdded: EdgeDiff[];
  edgesRemoved: EdgeDiff[];
  totalChanges: number;
}

export function computeFlowDiff(
  baseline: FlowGraph | null,
  comparison: FlowGraph | null
): FlowDiffReport {
  const nodesA = new Map<string, FlowNode>((baseline?.nodes || []).map((n) => [n.id, n]));
  const nodesB = new Map<string, FlowNode>((comparison?.nodes || []).map((n) => [n.id, n]));

  const nodesAdded: NodeDiff[] = [];
  const nodesRemoved: NodeDiff[] = [];
  const nodesModified: NodeDiff[] = [];

  // Check added and modified
  for (const [id, nodeB] of nodesB.entries()) {
    const nodeA = nodesA.get(id);
    const label = String(nodeB.data?.label || nodeB.id);
    if (!nodeA) {
      nodesAdded.push({ id, type: nodeB.type, label, change: "ADDED" });
    } else {
      const dataA = JSON.stringify(nodeA.data || {});
      const dataB = JSON.stringify(nodeB.data || {});
      if (nodeA.type !== nodeB.type || dataA !== dataB) {
        const changedKeys: string[] = [];
        const allKeys = new Set([...Object.keys(nodeA.data || {}), ...Object.keys(nodeB.data || {})]);
        for (const k of allKeys) {
          if (JSON.stringify(nodeA.data?.[k]) !== JSON.stringify(nodeB.data?.[k])) {
            changedKeys.push(k);
          }
        }
        nodesModified.push({
          id,
          type: nodeB.type,
          label,
          change: "MODIFIED",
          details: changedKeys.length > 0 ? `Changed: ${changedKeys.slice(0, 4).join(", ")}` : "Modified parameters",
        });
      }
    }
  }

  // Check removed
  for (const [id, nodeA] of nodesA.entries()) {
    if (!nodesB.has(id)) {
      const label = String(nodeA.data?.label || nodeA.id);
      nodesRemoved.push({ id, type: nodeA.type, label, change: "REMOVED" });
    }
  }

  // Edges comparison
  const edgesA = new Map<string, FlowEdge>((baseline?.edges || []).map((e) => [e.id, e]));
  const edgesB = new Map<string, FlowEdge>((comparison?.edges || []).map((e) => [e.id, e]));

  const edgesAdded: EdgeDiff[] = [];
  const edgesRemoved: EdgeDiff[] = [];

  for (const [id, eB] of edgesB.entries()) {
    if (!edgesA.has(id)) {
      edgesAdded.push({ id, source: eB.source, target: eB.target, change: "ADDED" });
    }
  }

  for (const [id, eA] of edgesA.entries()) {
    if (!edgesB.has(id)) {
      edgesRemoved.push({ id, source: eA.source, target: eA.target, change: "REMOVED" });
    }
  }

  const totalChanges =
    nodesAdded.length +
    nodesRemoved.length +
    nodesModified.length +
    edgesAdded.length +
    edgesRemoved.length;

  return {
    nodesAdded,
    nodesRemoved,
    nodesModified,
    edgesAdded,
    edgesRemoved,
    totalChanges,
  };
}
