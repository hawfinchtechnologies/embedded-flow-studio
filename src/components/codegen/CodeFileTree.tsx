import React from "react";
import { FileCode2, FolderOpen } from "lucide-react";
import type { GeneratedFile, GeneratedFileRole } from "../../services/codegen";

interface CodeFileTreeProps {
  files: GeneratedFile[];
  activePath: string;
  onSelectFile: (path: string) => void;
}

const ROLE_LABELS: Record<GeneratedFileRole, { label: string; tone: string }> = {
  entry: { label: "Sketch", tone: "bg-apple-blue/15 text-apple-blue border-apple-blue/30" },
  pins: { label: "Pins", tone: "bg-apple-amber/15 text-apple-amber border-apple-amber/30" },
  secrets: { label: "Secrets", tone: "bg-apple-green/15 text-apple-green border-apple-green/30" },
  network: { label: "Network", tone: "bg-sky-500/15 text-sky-400 border-sky-500/30" },
  sensors: { label: "Sensors", tone: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  protocols: { label: "Bus", tone: "bg-apple-purple/15 text-apple-purple border-apple-purple/30" },
  tasks: { label: "Tasks", tone: "bg-rose-500/15 text-rose-400 border-rose-500/30" },
  config: { label: "Config", tone: "bg-apple-card text-apple-muted border-apple-border" },
};

export const CodeFileTree: React.FC<CodeFileTreeProps> = ({
  files,
  activePath,
  onSelectFile,
}) => {
  return (
    <aside
      aria-label="Sketch files"
      className="w-56 shrink-0 flex flex-col border-r border-apple-border bg-apple-surface/80 overflow-hidden"
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-apple-border text-[10px] font-semibold uppercase tracking-wide text-apple-muted">
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <FolderOpen size={12} className="text-apple-blue shrink-0" />
          Sketch Folder
        </span>
        <span className="font-mono text-apple-text/80">{files.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto py-1" role="listbox" aria-label="Generated sketch files">
        {files.map((file) => {
          const isActive = file.path === activePath;
          const badge = ROLE_LABELS[file.role] ?? ROLE_LABELS.config;
          return (
            <button
              key={file.path}
              type="button"
              role="option"
              aria-selected={isActive}
              onClick={() => onSelectFile(file.path)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left transition-colors border-l-2 ${
                isActive
                  ? "bg-apple-blue/10 border-apple-blue text-apple-text"
                  : "border-transparent text-apple-muted hover:bg-apple-card/60 hover:text-apple-text"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileCode2
                  size={13}
                  className={`shrink-0 ${isActive ? "text-apple-blue" : "text-apple-muted"}`}
                />
                <div className="min-w-0">
                  <div className="font-mono text-[11px] truncate">{file.path}</div>
                  <div className="text-[10px] text-apple-muted">{file.lineCount} lines</div>
                </div>
              </div>
              <span
                className={`px-1.5 py-0.5 rounded border text-[9px] font-medium whitespace-nowrap shrink-0 ${badge.tone}`}
              >
                {badge.label}
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
