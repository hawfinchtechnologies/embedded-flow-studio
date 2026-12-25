import React, { useState, useEffect, useCallback } from "react";
import { X, ShieldCheck, ShieldAlert, Download, RefreshCw, Filter, FileText } from "lucide-react";
import { TauriApi } from "../../services/tauri";
import { useDialogStore } from "../../store/useDialogStore";
import type { AuditEvent, AuditVerificationReport } from "../../types/audit";

interface AuditLogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuditLogModal: React.FC<AuditLogModalProps> = ({ isOpen, onClose }) => {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [report, setReport] = useState<AuditVerificationReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [filterAction, setFilterAction] = useState<string>("all");
  const showToast = useDialogStore((s) => s.showToast);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await TauriApi.getAuditEvents();
      setEvents(data.reverse());
    } catch (e) {
      console.error("Failed loading audit journal:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleVerify = useCallback(async () => {
    setVerifying(true);
    try {
      const rep = await TauriApi.verifyAuditLog();
      setReport(rep);
    } catch (e) {
      console.error("Failed verifying audit log:", e);
    } finally {
      setVerifying(false);
    }
  }, []);

  const handleExport = async () => {
    try {
      const dest = await TauriApi.pickSaveFlowFile("audit_journal_export.jsonl");
      if (dest) {
        const count = await TauriApi.exportAuditLog(dest);
        showToast(`Exported ${count} signed events to ${dest.split(/[/\\]/).pop()}`, "success");
      }
    } catch (e) {
      showToast(`Export failed: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  useEffect(() => {
    if (isOpen) {
      void fetchEvents();
      void handleVerify();
    }
  }, [isOpen, fetchEvents, handleVerify]);

  if (!isOpen) return null;

  const filteredEvents =
    filterAction === "all" ? events : events.filter((e) => e.action === filterAction);

  const getActionColor = (action: string) => {
    switch (action) {
      case "flash":
        return "bg-apple-purple/15 text-apple-purple border-apple-purple/35";
      case "save":
        return "bg-apple-blue/15 text-apple-blue border-apple-blue/35";
      case "health_check":
        return "bg-apple-green/15 text-apple-green border-apple-green/35";
      case "lock_change":
        return "bg-apple-amber/15 text-apple-amber border-apple-amber/35";
      case "cli_invoke":
        return "bg-apple-teal/15 text-apple-teal border-apple-teal/35";
      default:
        return "bg-apple-card text-apple-text border-apple-border";
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Audit Trail Journal"
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-4xl max-h-[85vh]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-apple-purple/15 border border-apple-purple/30 text-apple-purple">
              <FileText size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-apple-text">Signed Audit Trail</h2>
              <p className="text-[11px] text-apple-muted">
                Tamper-evident signed operational journal
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {report && (
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-medium border flex items-center gap-1.5 whitespace-nowrap ${
                  report.isValid
                    ? "bg-apple-green/15 text-apple-green border-apple-green/35"
                    : "bg-apple-red/15 text-apple-red border-apple-red/35"
                }`}
              >
                {report.isValid ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
                {report.isValid
                  ? "Integrity Verified (0 Tampered)"
                  : `Tampered Entries (${report.tamperedCount})`}
              </span>
            )}
            <button type="button" onClick={onClose} aria-label="Close audit log" className="studio-icon-btn">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-2.5 bg-apple-elevated/40 border-b border-apple-border text-xs shrink-0">
          <div className="flex items-center gap-2">
            <Filter size={13} className="text-apple-muted" />
            <select
              value={filterAction}
              onChange={(e) => setFilterAction(e.target.value)}
              aria-label="Filter audit events"
              className="studio-select py-1"
            >
              <option value="all">All Event Types ({events.length})</option>
              <option value="flash">Flash Operations</option>
              <option value="save">Flow Saves</option>
              <option value="health_check">Health Diagnostics</option>
              <option value="lock_change">Flow Lock State</option>
              <option value="cli_invoke">CLI Invocations</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleVerify()}
              disabled={verifying}
              className="studio-btn-secondary py-1"
            >
              <RefreshCw size={12} className={verifying ? "animate-spin" : ""} /> Verify
            </button>
            <button type="button" onClick={() => void handleExport()} className="studio-btn-primary py-1">
              <Download size={12} /> Export Signed Log
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-2.5 font-mono text-xs bg-apple-bg/40">
          {loading ? (
            <div className="text-center py-12 text-apple-muted font-sans">Loading audit records...</div>
          ) : filteredEvents.length === 0 ? (
            <div className="text-center py-12 text-apple-muted font-sans">No audit events recorded yet.</div>
          ) : (
            filteredEvents.map((evt) => (
              <div
                key={evt.id}
                className="p-3 bg-apple-surface border border-apple-border rounded-xl hover:border-apple-borderStrong transition-colors"
              >
                <div className="flex items-center justify-between mb-1.5 gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${getActionColor(evt.action)}`}
                    >
                      {evt.action.toUpperCase()}
                    </span>
                    <span className="text-apple-muted font-sans">
                      {new Date(evt.timestamp).toLocaleString()}
                    </span>
                    <span className="text-apple-muted font-sans">by {evt.actor}</span>
                  </div>
                  {evt.signature && (
                    <span
                      className="text-[10px] text-apple-muted font-mono truncate max-w-[180px]"
                      title={evt.signature}
                    >
                      sig:{evt.signature.slice(0, 14)}...
                    </span>
                  )}
                </div>
                <div className="text-apple-text text-[11px] bg-apple-bg p-2.5 rounded-lg border border-apple-border overflow-x-auto whitespace-pre-wrap">
                  {JSON.stringify(evt.details, null, 2)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
