import React from "react";
import { X } from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";

interface BaseNodeProps {
  id: string;
  title: string;
  subtitle?: string;
  category: "io" | "logic" | "network" | "cloud" | "power";
  icon: React.ReactNode;
  children: React.ReactNode;
  warning?: string;
  error?: string;
}

const CATEGORY_BADGES: Record<BaseNodeProps["category"], string> = {
  io: "border-apple-blue/30 bg-apple-blue/10 text-apple-blue",
  logic: "border-apple-purple/30 bg-apple-purple/10 text-apple-purple",
  network: "border-apple-teal/30 bg-apple-teal/10 text-apple-teal",
  cloud: "border-apple-green/30 bg-apple-green/10 text-apple-green",
  power: "border-apple-amber/30 bg-apple-amber/10 text-apple-amber",
};

const CATEGORY_STRIP: Record<BaseNodeProps["category"], string> = {
  io: "bg-apple-blue",
  logic: "bg-apple-purple",
  network: "bg-apple-teal",
  cloud: "bg-apple-green",
  power: "bg-apple-amber",
};

export const BaseNode: React.FC<BaseNodeProps> = ({
  id,
  title,
  subtitle,
  category,
  icon,
  children,
  warning,
  error,
}) => {
  const deleteNode = useFlowStore((s) => s.deleteNode);

  return (
    <div
      className={`studio-node-shell group min-w-[244px] max-w-[300px] rounded-xl border bg-apple-surface transition-colors shadow-node overflow-visible relative ${
        error
          ? "border-apple-red/70 ring-1 ring-apple-red/35"
          : warning
          ? "border-apple-amber/65"
          : "border-apple-border hover:border-apple-borderStrong"
      }`}
    >
      {/* Top 2px category accent strip */}
      <div className={`h-[2px] w-full rounded-t-xl ${CATEGORY_STRIP[category]}`} />

      {/* Node Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-apple-border bg-apple-elevated/55">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`p-1.5 rounded-lg border shrink-0 ${CATEGORY_BADGES[category]}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-apple-text tracking-tight truncate">
              {title}
            </div>
            {subtitle && (
              <div className="text-[10px] text-apple-muted font-mono truncate">{subtitle}</div>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => deleteNode(id)}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-apple-muted hover:text-apple-red transition-opacity p-1 rounded-md hover:bg-apple-cardHover shrink-0"
          title="Delete Node"
          aria-label={`Delete ${title}`}
        >
          <X size={13} />
        </button>
      </div>

      {/* Node Body */}
      <div className="p-3 space-y-2.5">{children}</div>

      {/* Warnings & Errors */}
      {(error || warning) && (
        <div
          className={`px-3 py-2 text-[10px] border-t rounded-b-xl flex items-start gap-1.5 ${
            error
              ? "bg-apple-red/10 border-apple-red/25 text-apple-red"
              : "bg-apple-amber/10 border-apple-amber/25 text-apple-amber"
          }`}
        >
          <span className="font-semibold shrink-0">{error ? "Error:" : "Note:"}</span>
          <span className="leading-tight">{error || warning}</span>
        </div>
      )}
    </div>
  );
};
