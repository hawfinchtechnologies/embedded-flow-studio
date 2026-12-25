import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  FilePlus,
  FolderOpen,
  Save,
  FileDown,
  Clock,
  Lock,
  ChevronDown,
  History,
  LayoutTemplate,
  Network,
  ShieldCheck,
} from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";
import { useDialogStore } from "../../store/useDialogStore";

interface FileMenuProps {
  onOpenHistory?: () => void;
  onOpenTemplates?: () => void;
  onOpenLock?: () => void;
  onOpenAudit?: () => void;
  onOpenTopology?: () => void;
}

export const FileMenu: React.FC<FileMenuProps> = ({
  onOpenHistory,
  onOpenTemplates,
  onOpenLock,
  onOpenAudit,
  onOpenTopology,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeFilePath = useFlowStore((s) => s.activeFilePath);
  const recentFiles = useFlowStore((s) => s.recentFiles);
  const isSaving = useFlowStore((s) => s.isSaving);
  const createNewFlow = useFlowStore((s) => s.createNewFlow);
  const openFlowDialog = useFlowStore((s) => s.openFlowDialog);
  const saveFlow = useFlowStore((s) => s.saveFlow);
  const saveAsFlowDialog = useFlowStore((s) => s.saveAsFlowDialog);
  const loadFlowFromFile = useFlowStore((s) => s.loadFlowFromFile);
  const confirmDialog = useDialogStore((s) => s.confirmDialog);
  const showToast = useDialogStore((s) => s.showToast);

  const activeFileName = activeFilePath ? activeFilePath.split(/[/\\]/).pop() : "Untitled Flow";

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleNew = useCallback(async () => {
    setIsOpen(false);
    const ok = await confirmDialog({
      title: "Create New Flow",
      message: "Unsaved changes in the current workspace will be cleared. Continue?",
      confirmLabel: "Create New",
      tone: "danger",
    });
    if (ok) {
      createNewFlow();
      showToast("Created a new empty workspace.", "info");
    }
  }, [confirmDialog, createNewFlow, showToast]);

  const handleOpen = useCallback(async () => {
    setIsOpen(false);
    await openFlowDialog();
  }, [openFlowDialog]);

  const handleSave = useCallback(async () => {
    setIsOpen(false);
    try {
      if (!activeFilePath) {
        const saved = await saveAsFlowDialog();
        if (saved) showToast("Flow saved successfully.", "success");
      } else {
        await saveFlow(activeFilePath);
        showToast("Flow saved successfully.", "success");
      }
    } catch (err) {
      showToast(`Failed to save flow: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }, [activeFilePath, saveAsFlowDialog, saveFlow, showToast]);

  const handleSaveAs = useCallback(async () => {
    setIsOpen(false);
    try {
      const saved = await saveAsFlowDialog();
      if (saved) showToast("Flow saved to new file.", "success");
    } catch (err) {
      showToast(`Failed to save flow: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }, [saveAsFlowDialog, showToast]);

  const handleOpenRecent = async (path: string) => {
    setIsOpen(false);
    await loadFlowFromFile(path);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (!isCmdOrCtrl) return;

      if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        if (e.shiftKey) void handleSaveAs();
        else void handleSave();
      } else if (e.key === "o" || e.key === "O") {
        e.preventDefault();
        void handleOpen();
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        void handleNew();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleNew, handleOpen, handleSave, handleSaveAs]);

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label="File menu"
          className={`flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
            isOpen
              ? "bg-apple-card border-apple-borderStrong text-apple-text"
              : "border-transparent hover:bg-apple-cardHover text-apple-text/85 hover:text-apple-text"
          }`}
        >
          <span>File</span>
          <ChevronDown
            size={11}
            className={`opacity-65 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
          />
        </button>

        <div
          className="hidden xl:flex items-center gap-1.5 h-7 text-[11px] text-apple-muted bg-apple-card border border-apple-border px-2 rounded-lg font-mono truncate max-w-[165px]"
          title={activeFilePath || "Untitled Flow (Encrypted container)"}
        >
          <Lock size={10} className="text-apple-green shrink-0" />
          <span className="truncate">{activeFileName}</span>
        </div>
      </div>

      {isOpen && (
        <div className="absolute left-0 mt-1.5 w-60 rounded-xl bg-apple-surface border border-apple-borderStrong shadow-apple py-1.5 z-50 text-apple-text text-xs">
          <button
            type="button"
            onClick={() => void handleNew()}
            aria-label="New Flow"
            className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <FilePlus size={13} className="text-apple-blue" />
              <span>New Flow</span>
            </span>
            <span className="text-[10px] text-apple-muted font-mono">⌘N</span>
          </button>

          <button
            type="button"
            onClick={() => void handleOpen()}
            aria-label="Open Flow"
            className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <FolderOpen size={13} className="text-apple-amber" />
              <span>Open Flow...</span>
            </span>
            <span className="text-[10px] text-apple-muted font-mono">⌘O</span>
          </button>

          {onOpenTemplates && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenTemplates();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors whitespace-nowrap"
            >
              <LayoutTemplate size={13} className="text-apple-blue" />
              <span>Templates Library...</span>
            </button>
          )}

          {onOpenHistory && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenHistory();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors whitespace-nowrap"
            >
              <History size={13} className="text-apple-teal" />
              <span>Version History...</span>
            </button>
          )}

          {onOpenTopology && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenTopology();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors whitespace-nowrap"
            >
              <Network size={13} className="text-apple-green" />
              <span>Topology Studio...</span>
            </button>
          )}

          {onOpenAudit && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenAudit();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors whitespace-nowrap"
            >
              <ShieldCheck size={13} className="text-apple-purple" />
              <span>Audit Trail Journal...</span>
            </button>
          )}

          {onOpenLock && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenLock();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors whitespace-nowrap"
            >
              <Lock size={13} className="text-apple-amber" />
              <span>Lock / Unlock Flow...</span>
            </button>
          )}

          <div className="my-1 border-t border-apple-border" />

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving}
            aria-label="Save Flow"
            className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <Save size={13} className="text-apple-green" />
              <span>Save</span>
            </span>
            <span className="text-[10px] text-apple-muted font-mono">⌘S</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveAs()}
            disabled={isSaving}
            aria-label="Save Flow As"
            className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-apple-blue/15 hover:text-apple-blue transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <FileDown size={13} className="text-apple-purple" />
              <span>Save As...</span>
            </span>
            <span className="text-[10px] text-apple-muted font-mono">⇧⌘S</span>
          </button>

          {recentFiles.length > 0 && (
            <>
              <div className="my-1 border-t border-apple-border" />
              <div className="px-3 py-1 text-[10px] text-apple-muted font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Clock size={10} />
                <span>Recent Flows</span>
              </div>
              <div className="max-h-32 overflow-y-auto">
                {recentFiles.map((file) => (
                  <button
                    key={file}
                    type="button"
                    onClick={() => void handleOpenRecent(file)}
                    className="w-full text-left px-3 py-1 hover:bg-apple-cardHover text-[11px] text-apple-text/85 hover:text-apple-text truncate block font-mono"
                    title={file}
                  >
                    {file.split(/[/\\]/).pop()}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="my-1 border-t border-apple-border" />
          <div className="px-3 py-1 text-[10px] text-apple-muted flex items-center gap-1.5">
            <Lock size={10} className="text-apple-green shrink-0" />
            <span>Encrypted Project File (.eflow)</span>
          </div>
        </div>
      )}
    </div>
  );
};
