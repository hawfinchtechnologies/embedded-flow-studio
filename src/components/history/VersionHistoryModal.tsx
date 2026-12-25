import React, { useState, useEffect, useMemo, useCallback } from "react";
import { X, Clock, Trash2, Plus } from "lucide-react";
import { TauriApi } from "../../services/tauri";
import { useFlowStore } from "../../store/useFlowStore";
import { useDialogStore } from "../../store/useDialogStore";
import { toFlowGraph } from "../../store/flowStoreActions";
import type { SnapshotSummary, FlowGraph } from "../../types/graph";
import { computeFlowDiff } from "./flowDiff";
import { SnapshotDiffPanel } from "./SnapshotDiffPanel";

interface VersionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({ isOpen, onClose }) => {
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedGraph, setSelectedGraph] = useState<FlowGraph | null>(null);
  const [loading, setLoading] = useState(false);

  const { nodes, edges, selectedTargetId } = useFlowStore();
  const confirmDialog = useDialogStore((s) => s.confirmDialog);
  const promptDialog = useDialogStore((s) => s.promptDialog);
  const showToast = useDialogStore((s) => s.showToast);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const currentGraph: FlowGraph = useMemo(
    () => toFlowGraph(nodes, edges, selectedTargetId),
    [nodes, edges, selectedTargetId]
  );

  const loadSnapshots = useCallback(async () => {
    try {
      setLoading(true);
      const list = await TauriApi.listFlowSnapshots();
      setSnapshots(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (e) {
      console.error("Failed loading snapshots:", e);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    if (isOpen) {
      void loadSnapshots();
    }
  }, [isOpen, loadSnapshots]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedGraph(null);
      return;
    }
    void TauriApi.loadFlowSnapshot(selectedId)
      .then((g) => setSelectedGraph(g))
      .catch(console.error);
  }, [selectedId]);

  const diffReport = useMemo(() => {
    if (!selectedGraph) return null;
    return computeFlowDiff(selectedGraph, currentGraph);
  }, [selectedGraph, currentGraph]);

  const handleCreateSnapshot = async () => {
    const label = await promptDialog({
      title: "Create Snapshot",
      message: "Enter a snapshot name or revision tag for the current canvas:",
      defaultValue: "Manual Checkpoint",
      placeholder: "e.g. Pre-calibration baseline",
      confirmLabel: "Save Snapshot",
    });
    if (!label) return;
    try {
      const summary = await TauriApi.saveFlowSnapshot(currentGraph, label);
      setSnapshots((prev) => [summary, ...prev]);
      setSelectedId(summary.id);
      showToast(`Saved snapshot "${label}".`, "success");
    } catch (e) {
      showToast(`Failed to save snapshot: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  const handleDeleteSnapshot = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await confirmDialog({
      title: "Delete Snapshot",
      message: "Delete this snapshot permanently? This action cannot be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await TauriApi.deleteFlowSnapshot(id);
      const remaining = snapshots.filter((s) => s.id !== id);
      setSnapshots(remaining);
      if (selectedId === id) {
        setSelectedId(remaining[0]?.id || null);
      }
      showToast("Snapshot deleted.", "info");
    } catch (err) {
      showToast(`Delete failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleRestore = async () => {
    if (!selectedGraph) return;
    const snapMeta = snapshots.find((s) => s.id === selectedId);
    const snapDate = snapMeta?.timestamp
      ? new Date(snapMeta.timestamp).toLocaleString()
      : "selected revision";
    const ok = await confirmDialog({
      title: "Restore Snapshot",
      message: `Restore canvas to "${snapMeta?.label || "snapshot"}" from ${snapDate}? Unsaved edits will be replaced.`,
      confirmLabel: "Restore Canvas",
      tone: "danger",
    });
    if (!ok) return;

    useFlowStore.setState({
      nodes: selectedGraph.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position || { x: 100, y: 100 },
        data: n.data,
      })),
      edges: selectedGraph.edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        animated: e.animated ?? true,
      })),
      selectedTargetId: selectedGraph.targetId || selectedTargetId,
    });
    void useFlowStore.getState().validateCurrentFlow();
    showToast(`Restored canvas from "${snapMeta?.label || "snapshot"}".`, "success");
    onClose();
  };

  const handleExport = async () => {
    if (!selectedGraph) return;
    const path = await TauriApi.pickSaveFlowFile(`Snapshot_${selectedId?.slice(0, 8)}.eflow`);
    if (path) {
      await TauriApi.saveFlow(selectedGraph, path);
      showToast("Exported snapshot container.", "success");
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Flow Version History"
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-4xl h-[600px]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-apple-teal/15 border border-apple-teal/30 text-apple-teal">
              <Clock size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-apple-text">
                Flow Version History &amp; Time Machine
              </h2>
              <p className="text-[11px] text-apple-muted">
                Inspect historical snapshots and graph diffs
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void handleCreateSnapshot()} className="studio-btn-primary">
              <Plus size={13} />
              <span>Snapshot Canvas</span>
            </button>
            <button type="button" onClick={onClose} aria-label="Close version history" className="studio-icon-btn">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 flex overflow-hidden">
          <div className="w-72 border-r border-apple-border flex flex-col bg-apple-elevated/40">
            <div className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-apple-muted border-b border-apple-border">
              Snapshots ({snapshots.length})
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {snapshots.length === 0 ? (
                <div className="text-xs text-apple-muted text-center py-12 px-3">
                  {loading
                    ? "Loading..."
                    : "No snapshots recorded yet. Snapshots are created automatically on save."}
                </div>
              ) : (
                snapshots.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => setSelectedId(s.id)}
                    className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      s.id === selectedId
                        ? "bg-apple-blue/10 border-apple-blue/50 text-apple-text"
                        : "bg-apple-surface border-apple-border hover:border-apple-borderStrong text-apple-text"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-semibold text-xs truncate">{s.label}</span>
                      <button
                        type="button"
                        onClick={(e) => void handleDeleteSnapshot(s.id, e)}
                        className="hover:text-apple-red p-0.5 text-apple-muted transition-colors"
                        title="Delete snapshot"
                        aria-label={`Delete ${s.label}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <div className="text-[10px] text-apple-muted mb-1 font-mono">
                      {new Date(s.timestamp).toLocaleString()}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-apple-muted">
                      <span className="px-1.5 py-0.5 rounded bg-apple-card border border-apple-border font-mono text-[9px] uppercase">
                        {s.targetId}
                      </span>
                      <span>
                        {s.nodeCount} nodes · {s.edgeCount} wires
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="flex-1 flex flex-col bg-apple-bg/40 overflow-hidden">
            <SnapshotDiffPanel
              diffReport={selectedGraph ? diffReport : null}
              onExport={() => void handleExport()}
              onRestore={() => void handleRestore()}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
