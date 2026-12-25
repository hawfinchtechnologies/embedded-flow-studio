import React, { useEffect } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Info,
  Loader2,
  RefreshCw,
  RotateCw,
  Sparkles,
  X,
} from "lucide-react";
import { useUpdaterStore } from "../../store/useUpdaterStore";

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatReleaseDate(raw?: string): string | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

function parseReleaseNotes(notes: string): string[] {
  return notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== "---")
    .map((line) => line.replace(/^#{1,6}\s+/, "").replace(/^[-*]\s+/, "").trim())
    .filter(Boolean);
}

export const UpdateModal: React.FC = () => {
  const status = useUpdaterStore((s) => s.status);
  const isModalOpen = useUpdaterStore((s) => s.isModalOpen);
  const updateInfo = useUpdaterStore((s) => s.updateInfo);
  const progress = useUpdaterStore((s) => s.progress);
  const error = useUpdaterStore((s) => s.error);
  const errorSource = useUpdaterStore((s) => s.errorSource);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);
  const downloadAndInstall = useUpdaterStore((s) => s.downloadAndInstall);
  const restartApp = useUpdaterStore((s) => s.restartApp);
  const closeModal = useUpdaterStore((s) => s.closeModal);

  const canClose = status !== "installing";

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && canClose) {
        closeModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isModalOpen, canClose, closeModal]);

  if (!isModalOpen) return null;

  const currentVersion = updateInfo?.currentVersion ?? __APP_VERSION__;
  const releaseDate = formatReleaseDate(updateInfo?.date);
  const noteLines = updateInfo ? parseReleaseNotes(updateInfo.notes) : [];

  const handleRetry = () => {
    if (errorSource === "restart") {
      void restartApp();
    } else if (errorSource === "check") {
      void checkForUpdates({ silent: false });
    } else if (updateInfo) {
      void downloadAndInstall();
    } else {
      void checkForUpdates({ silent: false });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Software Update"
      className="studio-modal-backdrop select-none"
      onMouseDown={(e) => e.target === e.currentTarget && canClose && closeModal()}
    >
      <div className="studio-modal-panel w-full max-w-[520px] max-h-[85vh]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-apple-blue/15 text-apple-blue border border-apple-blue/30">
              <Sparkles size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-apple-text">Software Update</h2>
              <p className="text-[11px] text-apple-muted">
                Embedded Flow Studio · Current version v{currentVersion}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeModal}
            disabled={!canClose}
            aria-label="Close software update dialog"
            className="studio-icon-btn"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {status === "checking" && (
            <div className="flex items-center gap-3 p-4 rounded-xl border border-apple-border bg-apple-card">
              <Loader2 size={18} className="text-apple-blue animate-spin shrink-0" />
              <div>
                <p className="font-semibold text-apple-text">Checking for updates...</p>
                <p className="text-[11px] text-apple-muted mt-0.5">
                  Contacting the release channel to verify the latest signed version.
                </p>
              </div>
            </div>
          )}

          {status === "up-to-date" && (
            <div className="flex items-start gap-3 p-4 rounded-xl border border-apple-green/35 bg-apple-green/10">
              <CheckCircle2 size={18} className="text-apple-green shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-apple-text">Embedded Flow Studio is up to date</p>
                <p className="text-[11px] text-apple-muted mt-1">
                  You are running the latest available release (v{currentVersion}).
                </p>
              </div>
            </div>
          )}

          {status === "unsupported" && (
            <div className="flex items-start gap-3 p-4 rounded-xl border border-apple-border bg-apple-card">
              <Info size={18} className="text-apple-blue shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-apple-text">Desktop Application Required</p>
                <p className="text-[11px] text-apple-muted mt-1">
                  Automatic software updates are available when running the installed desktop application.
                </p>
              </div>
            </div>
          )}

          {updateInfo && (status === "available" || status === "downloading" || status === "installing" || status === "ready-to-restart") && (
            <>
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-apple-border bg-apple-card">
                <div>
                  <p className="text-[11px] text-apple-muted">Available Version</p>
                  <div className="flex items-center gap-2 mt-1 font-mono text-xs font-semibold text-apple-text">
                    <span className="px-1.5 py-0.5 rounded bg-apple-elevated border border-apple-border text-apple-muted">
                      v{currentVersion}
                    </span>
                    <ArrowRight size={12} className="text-apple-muted" />
                    <span className="px-1.5 py-0.5 rounded bg-apple-blue/15 border border-apple-blue/35 text-apple-blue">
                      v{updateInfo.version}
                    </span>
                  </div>
                </div>
                {releaseDate && (
                  <span className="text-[11px] text-apple-muted font-mono whitespace-nowrap">
                    Released {releaseDate}
                  </span>
                )}
              </div>

              {noteLines.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-apple-muted">
                    What&apos;s New
                  </p>
                  <div className="max-h-44 overflow-y-auto rounded-xl border border-apple-border bg-apple-bg/60 p-3">
                    <ul className="space-y-1.5 list-disc pl-4 text-[11px] text-apple-text leading-relaxed">
                      {noteLines.map((line, idx) => (
                        <li key={`${idx}-${line.slice(0, 24)}`}>{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}

          {status === "downloading" && (
            <div className="space-y-2 p-3.5 rounded-xl border border-apple-blue/30 bg-apple-blue/5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-apple-text flex items-center gap-1.5">
                  <Loader2 size={13} className="text-apple-blue animate-spin" />
                  Downloading verified update package...
                </span>
                <span className="font-mono text-apple-muted">
                  {progress?.percentage !== null && progress?.percentage !== undefined
                    ? `${progress.percentage}%`
                    : "Downloading"}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-apple-elevated overflow-hidden border border-apple-border">
                <div
                  role="progressbar"
                  aria-label="Update download progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress?.percentage ?? 0}
                  className={`h-full bg-apple-blue transition-all duration-150 ${
                    progress?.percentage === null ? "w-1/2 animate-pulse" : ""
                  }`}
                  style={
                    progress?.percentage !== null && progress?.percentage !== undefined
                      ? { width: `${progress.percentage}%` }
                      : undefined
                  }
                />
              </div>
              {progress && progress.downloadedBytes > 0 && (
                <p className="text-[10px] font-mono text-apple-muted text-right">
                  {progress.totalBytes
                    ? `${formatBytes(progress.downloadedBytes)} / ${formatBytes(progress.totalBytes)}`
                    : `${formatBytes(progress.downloadedBytes)} downloaded`}
                </p>
              )}
            </div>
          )}

          {status === "installing" && (
            <div className="flex items-center gap-3 p-3.5 rounded-xl border border-apple-amber/35 bg-apple-amber/10">
              <Loader2 size={16} className="text-apple-amber animate-spin shrink-0" />
              <div>
                <p className="font-semibold text-apple-text">Installing verified update...</p>
                <p className="text-[11px] text-apple-muted mt-0.5">
                  Please wait while the update package is verified and applied.
                </p>
              </div>
            </div>
          )}

          {status === "ready-to-restart" && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl border border-apple-green/35 bg-apple-green/10">
              <CheckCircle2 size={18} className="text-apple-green shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-apple-text">Update Ready to Apply</p>
                <p className="text-[11px] text-apple-muted mt-1">
                  Restart Embedded Flow Studio to finish applying version v{updateInfo?.version ?? currentVersion}.
                </p>
              </div>
            </div>
          )}

          {status === "error" && (
            <div className="flex items-start gap-3 p-4 rounded-xl border border-apple-red/40 bg-apple-red/10">
              <AlertTriangle size={18} className="text-apple-red shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-apple-text">Update Failed</p>
                <p className="text-[11px] text-apple-muted mt-1">
                  {error ?? "Software update could not be completed. Please try again later."}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="studio-modal-footer justify-end">
          {status === "available" && (
            <>
              <button type="button" onClick={closeModal} className="studio-btn-secondary">
                Later
              </button>
              <button
                type="button"
                onClick={() => void downloadAndInstall()}
                className="studio-btn-primary"
              >
                <Download size={13} />
                <span>Download &amp; Install</span>
              </button>
            </>
          )}

          {status === "ready-to-restart" && (
            <>
              <button type="button" onClick={closeModal} className="studio-btn-secondary">
                Later
              </button>
              <button
                type="button"
                onClick={() => void restartApp()}
                className="studio-btn-primary"
              >
                <RotateCw size={13} />
                <span>Restart Now</span>
              </button>
            </>
          )}

          {status === "error" && (
            <>
              <button type="button" onClick={closeModal} className="studio-btn-secondary">
                Close
              </button>
              <button type="button" onClick={handleRetry} className="studio-btn-primary">
                <RefreshCw size={13} />
                <span>Retry</span>
              </button>
            </>
          )}

          {(status === "up-to-date" || status === "unsupported" || status === "idle") && (
            <>
              <button
                type="button"
                onClick={() => void checkForUpdates({ silent: false })}
                className="studio-btn-secondary"
              >
                <RefreshCw size={13} />
                <span>Check Again</span>
              </button>
              <button type="button" onClick={closeModal} className="studio-btn-primary">
                Done
              </button>
            </>
          )}

          {(status === "checking" || status === "downloading") && (
            <button type="button" onClick={closeModal} className="studio-btn-secondary">
              Hide
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
