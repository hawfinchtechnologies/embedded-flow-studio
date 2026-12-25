import React from "react";
import { ArrowUpCircle, Loader2, RotateCw } from "lucide-react";
import { useUpdaterStore } from "../../store/useUpdaterStore";

export const UpdateStatusButton: React.FC = () => {
  const status = useUpdaterStore((s) => s.status);
  const updateInfo = useUpdaterStore((s) => s.updateInfo);
  const progress = useUpdaterStore((s) => s.progress);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);
  const openModal = useUpdaterStore((s) => s.openModal);

  const handleClick = () => {
    if (
      status === "available" ||
      status === "downloading" ||
      status === "installing" ||
      status === "ready-to-restart" ||
      status === "error" ||
      status === "checking"
    ) {
      openModal();
      return;
    }
    void checkForUpdates({ silent: false });
  };

  if (status === "ready-to-restart") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="h-7 px-2 rounded-lg border border-apple-green/45 bg-apple-green/15 hover:bg-apple-green/25 text-apple-green text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        title="Restart Embedded Flow Studio to apply update"
        aria-label="Restart to apply update"
      >
        <RotateCw size={12} className="shrink-0" />
        <span>Restart</span>
      </button>
    );
  }

  if (status === "downloading" || status === "installing") {
    const label =
      status === "installing"
        ? "Installing"
        : progress?.percentage !== null && progress?.percentage !== undefined
          ? `${progress.percentage}%`
          : "Updating";
    return (
      <button
        type="button"
        onClick={handleClick}
        className="h-7 px-2 rounded-lg border border-apple-blue/40 bg-apple-blue/15 text-apple-blue text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        title="View software update progress"
        aria-label="View software update progress"
      >
        <Loader2 size={12} className="animate-spin shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  if (status === "available" && updateInfo) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="h-7 px-2 rounded-lg border border-apple-blue/45 bg-apple-blue/15 hover:bg-apple-blue/25 text-apple-blue text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        title={`Update v${updateInfo.version} available`}
        aria-label={`Update v${updateInfo.version} available`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-apple-blue shrink-0" />
        <ArrowUpCircle size={12} className="shrink-0" />
        <span>v{updateInfo.version}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="studio-icon-btn"
      title="Check for Software Updates"
      aria-label="Check for Updates"
    >
      {status === "checking" ? (
        <Loader2 size={14} className="text-apple-blue animate-spin" />
      ) : (
        <ArrowUpCircle size={14} className="text-apple-blue" />
      )}
    </button>
  );
};
