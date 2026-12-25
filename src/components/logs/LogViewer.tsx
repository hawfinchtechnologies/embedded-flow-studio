import React, { useRef, useEffect } from "react";
import {
  Trash2,
  Copy,
  Check,
  Search,
  ArrowDown,
  Terminal,
} from "lucide-react";
import { useLogStore } from "../../store/useLogStore";
import type { LogFilterLevel, LogEntry } from "../../types/logs";

export const LogViewer: React.FC = () => {
  const logs = useLogStore((s) => s.logs);
  const filterLevel = useLogStore((s) => s.filterLevel);
  const searchQuery = useLogStore((s) => s.searchQuery);
  const autoScroll = useLogStore((s) => s.autoScroll);
  const setFilterLevel = useLogStore((s) => s.setFilterLevel);
  const setSearchQuery = useLogStore((s) => s.setSearchQuery);
  const setAutoScroll = useLogStore((s) => s.setAutoScroll);
  const clearLogs = useLogStore((s) => s.clearLogs);

  const [copied, setCopied] = React.useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const filteredLogs = logs.filter((log) => {
    if (filterLevel !== "ALL" && log.level !== filterLevel) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        log.message.toLowerCase().includes(q) ||
        log.target.toLowerCase().includes(q) ||
        log.level.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCopyLogs = () => {
    const text = filteredLogs
      .map((l) => `[${l.timestamp}] [${l.level}] [${l.target}] ${l.message}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getLevelColor = (level: LogEntry["level"]) => {
    switch (level) {
      case "ERROR":
        return "text-apple-red bg-apple-red/10 border-apple-red/25";
      case "WARN":
        return "text-apple-amber bg-apple-amber/10 border-apple-amber/25";
      case "INFO":
        return "text-apple-blue bg-apple-blue/10 border-apple-blue/25";
      case "DEBUG":
        return "text-apple-purple bg-apple-purple/10 border-apple-purple/25";
      case "TRACE":
      default:
        return "text-apple-muted bg-apple-card border-apple-border";
    }
  };

  const filterLevels: LogFilterLevel[] = ["ALL", "ERROR", "WARN", "INFO", "DEBUG"];

  return (
    <div className="flex flex-col h-full bg-apple-surface text-xs font-mono select-text">
      {/* Unified h-9 Console Toolbar */}
      <div className="h-9 flex items-center justify-between gap-2 px-3 border-b border-apple-border bg-apple-elevated/60 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal size={13} className="text-apple-blue shrink-0" />
          <span className="font-semibold text-apple-text text-[11px] font-sans whitespace-nowrap">
            Live System Console
          </span>
          <span className="text-[10px] text-apple-muted whitespace-nowrap">
            ({filteredLogs.length} events)
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative flex items-center">
            <Search size={11} className="absolute left-2 text-apple-muted pointer-events-none" />
            <input
              type="text"
              placeholder="Search logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="studio-input h-6 pl-6 pr-2 py-0 text-[11px] w-36 font-sans"
            />
          </div>

          <div className="flex items-center bg-apple-bg border border-apple-border rounded-lg p-0.5">
            {filterLevels.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilterLevel(lvl)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-sans font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filterLevel === lvl
                    ? "bg-apple-blue text-white"
                    : "text-apple-muted hover:text-apple-text"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAutoScroll(!autoScroll)}
            className={`h-6 w-6 inline-flex items-center justify-center rounded-md border transition-colors ${
              autoScroll
                ? "bg-apple-blue/15 border-apple-blue/40 text-apple-blue"
                : "bg-apple-card border-apple-border text-apple-muted hover:text-apple-text hover:bg-apple-cardHover"
            }`}
            title="Auto-scroll to bottom"
            aria-label="Toggle log auto-scroll"
          >
            <ArrowDown size={12} />
          </button>

          <button
            type="button"
            onClick={handleCopyLogs}
            className="h-6 w-6 inline-flex items-center justify-center rounded-md bg-apple-card border border-apple-border text-apple-muted hover:text-apple-text hover:bg-apple-cardHover transition-colors"
            title="Copy logs to clipboard"
            aria-label="Copy logs"
          >
            {copied ? <Check size={12} className="text-apple-green" /> : <Copy size={12} />}
          </button>

          <button
            type="button"
            onClick={clearLogs}
            className="h-6 w-6 inline-flex items-center justify-center rounded-md bg-apple-card border border-apple-border text-apple-muted hover:text-apple-red hover:border-apple-red/35 transition-colors"
            title="Clear console"
            aria-label="Clear logs"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {/* Log Entry Output Stream */}
      <div
        ref={logContainerRef}
        className="flex-1 overflow-y-auto p-2 space-y-0.5 font-mono text-[11px] leading-relaxed bg-apple-bg/50"
      >
        {filteredLogs.length === 0 ? (
          <div className="h-full flex items-center justify-center text-apple-muted font-sans text-xs">
            No system log events recorded
          </div>
        ) : (
          filteredLogs.map((log) => (
            <div
              key={log.id}
              className="flex items-start gap-2 py-0.5 px-1.5 rounded hover:bg-apple-cardHover transition-colors"
            >
              <span className="text-apple-muted text-[10px] select-none shrink-0">
                {log.timestamp.includes("T")
                  ? log.timestamp.split("T")[1]?.split(".")[0]
                  : log.timestamp}
              </span>

              <span
                className={`px-1 py-0.5 rounded text-[9px] font-bold border shrink-0 leading-none ${getLevelColor(
                  log.level
                )}`}
              >
                {log.level}
              </span>

              <span
                className="text-apple-purple text-[10px] shrink-0 max-w-[120px] truncate"
                title={log.target}
              >
                [{log.target}]
              </span>

              <span className="text-apple-text break-all flex-1">{log.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
