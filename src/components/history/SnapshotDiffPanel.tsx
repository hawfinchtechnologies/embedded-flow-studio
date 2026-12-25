import React from "react";
import { Download, RotateCcw, GitCommit } from "lucide-react";
import type { FlowDiffReport } from "./flowDiff";

interface SnapshotDiffPanelProps {
  diffReport: FlowDiffReport | null;
  onExport: () => void;
  onRestore: () => void;
}

export const SnapshotDiffPanel: React.FC<SnapshotDiffPanelProps> = ({
  diffReport,
  onExport,
  onRestore,
}) => {
  if (!diffReport) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-apple-muted">
        Select a snapshot from the timeline to view graph delta
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-apple-border bg-apple-elevated/40">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-apple-muted font-medium">Live Canvas Delta:</span>
          <span className="px-1.5 py-0.5 rounded bg-apple-green/15 text-apple-green font-mono text-[11px]">
            +{diffReport.nodesAdded.length}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-apple-red/15 text-apple-red font-mono text-[11px]">
            -{diffReport.nodesRemoved.length}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-apple-amber/15 text-apple-amber font-mono text-[11px]">
            ~{diffReport.nodesModified.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onExport} className="studio-btn-secondary py-1">
            <Download size={12} /> <span>Export</span>
          </button>
          <button type="button" onClick={onRestore} className="studio-btn-primary py-1">
            <RotateCcw size={12} />
            <span>Restore to Canvas</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {diffReport.totalChanges === 0 ? (
          <div className="text-center py-16 text-apple-muted text-xs">
            <GitCommit size={24} className="mx-auto mb-2 opacity-60" />
            <p className="font-semibold text-apple-text">Identical Graph Structure</p>
            <p>The current live canvas is identical to this snapshot.</p>
          </div>
        ) : (
          <>
            {diffReport.nodesAdded.length > 0 && (
              <div>
                <div className="text-[10px] font-semibold uppercase text-apple-green tracking-wider mb-1">
                  Added in Live Canvas ({diffReport.nodesAdded.length})
                </div>
                <div className="space-y-1">
                  {diffReport.nodesAdded.map((n) => (
                    <div
                      key={n.id}
                      className="p-2 rounded-lg bg-apple-green/10 border border-apple-green/25 text-xs flex justify-between"
                    >
                      <span className="font-medium text-apple-text">{n.label}</span>
                      <span className="font-mono text-[10px] text-apple-green">{n.type}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {diffReport.nodesModified.length > 0 && (
              <div>
                <div className="text-[10px] font-semibold uppercase text-apple-amber tracking-wider mb-1">
                  Modified Configuration ({diffReport.nodesModified.length})
                </div>
                <div className="space-y-1">
                  {diffReport.nodesModified.map((n) => (
                    <div
                      key={n.id}
                      className="p-2 rounded-lg bg-apple-amber/10 border border-apple-amber/25 text-xs"
                    >
                      <div className="flex justify-between">
                        <span className="font-medium text-apple-text">{n.label}</span>
                        <span className="font-mono text-[10px] text-apple-amber">{n.type}</span>
                      </div>
                      {n.details && (
                        <div className="text-[10px] text-apple-muted font-mono mt-0.5">{n.details}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {diffReport.nodesRemoved.length > 0 && (
              <div>
                <div className="text-[10px] font-semibold uppercase text-apple-red tracking-wider mb-1">
                  Removed from Live Canvas ({diffReport.nodesRemoved.length})
                </div>
                <div className="space-y-1">
                  {diffReport.nodesRemoved.map((n) => (
                    <div
                      key={n.id}
                      className="p-2 rounded-lg bg-apple-red/10 border border-apple-red/25 text-xs flex justify-between"
                    >
                      <span className="font-medium text-apple-text">{n.label}</span>
                      <span className="font-mono text-[10px] text-apple-red">{n.type}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(diffReport.edgesAdded.length > 0 || diffReport.edgesRemoved.length > 0) && (
              <div className="p-2.5 rounded-lg bg-apple-surface border border-apple-border text-xs flex gap-3 text-apple-text font-mono">
                <span className="text-apple-muted">Wires:</span>
                <span className="text-apple-green">+{diffReport.edgesAdded.length} added</span>
                <span className="text-apple-red">-{diffReport.edgesRemoved.length} removed</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
