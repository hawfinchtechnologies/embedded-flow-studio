import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Copy,
  Check,
  Download,
  Code,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  FolderTree,
  FileCode2,
} from "lucide-react";
import {
  buildSketchZip,
  getTargetProfile,
  type CodegenLayout,
  type GeneratedCode,
} from "../../services/codegen";
import { useDialogStore } from "../../store/useDialogStore";
import type { TargetDefinition } from "../../types/device";
import { CodeFileTree } from "./CodeFileTree";
import { CodeExportGuide } from "./CodeExportGuide";

interface CodeExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  generatedCode: GeneratedCode | null;
  portPath?: string;
  target?: TargetDefinition | null;
  targetId?: string;
  onToggleObfuscation?: (obfuscate: boolean) => void;
  onToggleLayout?: (layout: CodegenLayout) => void;
}

export const CodeExportModal: React.FC<CodeExportModalProps> = ({
  isOpen,
  onClose,
  generatedCode,
  portPath,
  target,
  targetId,
  onToggleObfuscation,
  onToggleLayout,
}) => {
  const [copiedMode, setCopiedMode] = useState<"file" | "all" | null>(null);
  const [activeTab, setActiveTab] = useState<"code" | "guide">("code");
  const [activeFilePath, setActiveFilePath] = useState<string>("embedded_flow_studio.ino");
  const hasSelectedTarget = Boolean(target || targetId?.trim());
  const effectiveTargetId = target?.id || targetId?.trim() || "esp32";
  const profile = getTargetProfile(effectiveTargetId);
  const boardName = target?.name ?? (hasSelectedTarget ? profile.displayName : "Not Selected (ESP32 preview)");

  const files = useMemo(() => {
    if (!generatedCode) return [];
    if (generatedCode.files && generatedCode.files.length > 0) return generatedCode.files;
    return [
      {
        path: generatedCode.filename,
        content: generatedCode.sourceCode,
        role: "entry" as const,
        lineCount: generatedCode.sourceCode.split("\n").length,
      },
    ];
  }, [generatedCode]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activeFilePath) ?? files[0] ?? null,
    [files, activeFilePath]
  );

  useEffect(() => {
    if (!files.some((f) => f.path === activeFilePath) && files[0]) {
      setActiveFilePath(files[0].path);
    }
  }, [files, activeFilePath]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !generatedCode) return null;

  const isModular = generatedCode.layout === "modular" && files.length > 1;
  const totalLines = files.reduce((sum, f) => sum + f.lineCount, 0);

  const handleCopyFile = () => {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.content);
    setCopiedMode("file");
    useDialogStore.getState().showToast(`Copied ${activeFile.path} to clipboard.`, "success", 2500);
    setTimeout(() => setCopiedMode(null), 2000);
  };

  const handleCopyAll = () => {
    const bundleText = files
      .map((f) => `// ===== FILE: ${f.path} =====\n${f.content}`)
      .join("\n\n");
    navigator.clipboard.writeText(bundleText);
    setCopiedMode("all");
    useDialogStore.getState().showToast(`Copied all ${files.length} sketch files.`, "success", 2500);
    setTimeout(() => setCopiedMode(null), 2000);
  };

  const handleDownloadZip = () => {
    try {
      const zipBytes = buildSketchZip(generatedCode, "embedded_flow_studio");
      const blob = new Blob([zipBytes as BlobPart], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "embedded_flow_studio.zip";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      useDialogStore.getState().showToast(
        `Downloaded embedded_flow_studio.zip (${files.length} sketch file${files.length === 1 ? "" : "s"}).`,
        "success",
        3000
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not build sketch archive.";
      useDialogStore.getState().showToast(msg, "error", 5000);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Target Firmware Code"
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-5xl max-h-[86vh] font-sans text-xs">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-apple-blue/15 text-apple-blue border border-apple-blue/30 shrink-0">
              <Code size={15} />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-sm text-apple-text truncate">
                Target Firmware &amp; Execution Code
              </h2>
              <span className="text-[11px] text-apple-muted font-mono">
                {generatedCode.filename} · {files.length} file{files.length === 1 ? "" : "s"} · {totalLines} lines
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleLayout && (
              <div className="flex items-center bg-apple-bg border border-apple-border rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => onToggleLayout("modular")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    generatedCode.layout === "modular"
                      ? "bg-apple-blue text-white"
                      : "text-apple-muted hover:text-apple-text"
                  }`}
                >
                  <FolderTree size={12} />
                  <span>Modular Sketch</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLayout("single")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    generatedCode.layout === "single"
                      ? "bg-apple-blue text-white"
                      : "text-apple-muted hover:text-apple-text"
                  }`}
                >
                  <FileCode2 size={12} />
                  <span>Single File</span>
                </button>
              </div>
            )}

            {onToggleObfuscation && (
              <button
                type="button"
                onClick={() => onToggleObfuscation(!generatedCode.isObfuscated)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  generatedCode.isObfuscated
                    ? "bg-apple-green/10 border-apple-green/35 text-apple-green"
                    : "bg-apple-amber/10 border-apple-amber/35 text-apple-amber"
                }`}
                title="Toggle Compile-Time Credential Masking"
              >
                {generatedCode.isObfuscated ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
                <span>{generatedCode.isObfuscated ? "Masking: ON" : "Plaintext Strings"}</span>
              </button>
            )}

            <div className="flex items-center bg-apple-bg border border-apple-border rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab("code")}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "code" ? "bg-apple-blue text-white" : "text-apple-muted hover:text-apple-text"
                }`}
              >
                Source Files
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("guide")}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "guide" ? "bg-apple-blue text-white" : "text-apple-muted hover:text-apple-text"
                }`}
              >
                Flash &amp; Security Guide
              </button>
            </div>

            <button type="button" onClick={onClose} aria-label="Close firmware modal" className="studio-icon-btn">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col p-4 bg-apple-bg/50">
          {activeTab === "code" ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              {!hasSelectedTarget && (
                <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-apple-amber/10 border border-apple-amber/40 text-apple-amber text-[11px] flex items-center gap-2">
                  <AlertTriangle size={13} className="shrink-0" />
                  <span>
                    Target Silicon is not selected. Showing ESP32 preview — select a board in the left sidebar before flashing.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pb-2.5 flex-wrap">
                <span className="text-apple-muted text-[11px] whitespace-nowrap">
                  Target Board: <span className="font-mono text-apple-blue">{boardName}</span> | Port:{" "}
                  <span className="font-mono text-apple-green">{portPath || "Not connected"}</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyFile}
                    className="studio-btn-secondary py-1 whitespace-nowrap shrink-0"
                  >
                    {copiedMode === "file" ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedMode === "file" ? "Copied!" : isModular ? "Copy File" : "Copy Code"}</span>
                  </button>
                  {isModular && (
                    <button
                      type="button"
                      onClick={handleCopyAll}
                      className="studio-btn-secondary py-1 whitespace-nowrap shrink-0"
                    >
                      {copiedMode === "all" ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedMode === "all" ? "Copied All!" : "Copy All"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    className="studio-btn-primary py-1 whitespace-nowrap shrink-0"
                  >
                    <Download size={12} />
                    <span>Download .zip</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 flex overflow-hidden rounded-xl border border-apple-border bg-apple-surface min-h-[340px]">
                {isModular && (
                  <CodeFileTree
                    files={files}
                    activePath={activeFile?.path ?? generatedCode.filename}
                    onSelectFile={setActiveFilePath}
                  />
                )}
                <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                  {activeFile && (
                    <div className="flex items-center justify-between px-3 py-1.5 border-b border-apple-border bg-apple-bg/40 text-[11px]">
                      <span className="font-mono text-apple-text">{activeFile.path}</span>
                      <span className="text-apple-muted">{activeFile.lineCount} lines</span>
                    </div>
                  )}
                  <div className="flex-1 overflow-auto p-3.5 font-mono text-[11px] text-apple-text leading-relaxed select-text">
                    <pre>{activeFile?.content ?? generatedCode.sourceCode}</pre>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <CodeExportGuide boardName={boardName} portPath={portPath} profile={profile} />
          )}
        </div>

        <div className="studio-modal-footer">
          <span className="text-[10px] text-apple-muted font-mono">
            Layout: {generatedCode.layout === "modular" ? "MODULAR SKETCH (.ino + .h)" : "SINGLE FILE (.ino)"}
          </span>
          <button type="button" onClick={onClose} className="studio-btn-secondary">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
