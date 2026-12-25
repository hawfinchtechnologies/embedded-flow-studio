import React from "react";
import { ArrowUpCircle, CheckCircle2, Loader2, RefreshCw, RotateCw } from "lucide-react";
import { useUpdaterStore } from "../../store/useUpdaterStore";

export const SoftwareUpdateCard: React.FC = () => {
  const status = useUpdaterStore((s) => s.status);
  const updateInfo = useUpdaterStore((s) => s.updateInfo);
  const lastCheckedAt = useUpdaterStore((s) => s.lastCheckedAt);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);
  const openModal = useUpdaterStore((s) => s.openModal);

  const handleAction = () => {
    if (
      status === "available" ||
      status === "downloading" ||
      status === "installing" ||
      status === "ready-to-restart"
    ) {
      openModal();
      return;
    }
    void checkForUpdates({ silent: false });
  };

  const statusText = (() => {
    switch (status) {
      case "checking":
        return "Checking for updates...";
      case "available":
        return updateInfo ? `Version v${updateInfo.version} is available.` : "An update is available.";
      case "downloading":
        return "Downloading signed update package...";
      case "installing":
        return "Installing verified update...";
      case "ready-to-restart":
        return "Update installed. Restart to apply.";
      case "up-to-date":
        return "You are running the latest version.";
      case "unsupported":
        return "Available in the installed desktop application.";
      case "error":
        return "Last update check failed. Try again.";
      default:
        return "Checks for cryptographically signed desktop releases.";
    }
  })();

  return (
    <div className="p-3.5 rounded-xl border border-apple-border bg-apple-card flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-apple-text">Software Updates</span>
          <span className="text-[10px] font-mono text-apple-muted bg-apple-elevated px-1.5 py-0.5 rounded border border-apple-border whitespace-nowrap">
            v{__APP_VERSION__}
          </span>
          {status === "up-to-date" && <CheckCircle2 size={12} className="text-apple-green shrink-0" />}
        </div>
        <p className="text-[11px] text-apple-muted mt-1">{statusText}</p>
        {lastCheckedAt && (
          <p className="text-[10px] text-apple-muted/80 font-mono mt-0.5">
            Last checked: {lastCheckedAt.slice(0, 19).replace("T", " ")} UTC
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={handleAction}
        disabled={status === "checking"}
        className="studio-btn-secondary whitespace-nowrap shrink-0"
      >
        {status === "checking" ? (
          <Loader2 size={13} className="animate-spin shrink-0" />
        ) : status === "ready-to-restart" ? (
          <RotateCw size={13} className="text-apple-green shrink-0" />
        ) : status === "available" ? (
          <ArrowUpCircle size={13} className="text-apple-blue shrink-0" />
        ) : (
          <RefreshCw size={13} className="shrink-0" />
        )}
        <span>
          {status === "available" && updateInfo
            ? `Update to v${updateInfo.version}`
            : status === "ready-to-restart"
              ? "Restart to Apply"
              : "Check for Updates"}
        </span>
      </button>
    </div>
  );
};
