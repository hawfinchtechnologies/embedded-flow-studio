import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Filter } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

const FILTER_TYPES = [
  { id: "ema", label: "EMA", desc: "Exponential Moving Avg" },
  { id: "sma", label: "SMA", desc: "Simple Moving Avg" },
  { id: "median", label: "Median", desc: "Spike Filter" },
] as const;

export const SignalFilterNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const filterType = (nodeData.filterType as (typeof FILTER_TYPES)[number]["id"]) ?? "ema";
  const alpha = nodeData.alpha ?? 0.2;
  const windowSize = nodeData.windowSize ?? 5;

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const getEmaLabel = (a: number) => {
    if (a <= 0.15) return "Very Smooth (High Latency)";
    if (a <= 0.3) return "Moderate Smoothing";
    if (a <= 0.6) return "Balanced Response";
    return "Fast Response (Less Filter)";
  };

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Signal Filter"}
      subtitle={`${filterType.toUpperCase()} • ${filterType === "ema" ? `α=${alpha.toFixed(2)}` : `N=${windowSize}`}`}
      category="logic"
      icon={<Filter size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="in"
        dataType="analog"
        label="in (raw float signal)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="out"
        dataType="analog"
        label="out (filtered float signal)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Filter Algorithm</label>
          <div className="grid grid-cols-3 gap-1">
            {FILTER_TYPES.map((ft) => (
              <button
                key={ft.id}
                type="button"
                onClick={() => updateNodeData(id, { filterType: ft.id })}
                className={`py-1 text-[11px] font-medium rounded-lg border transition-colors ${
                  filterType === ft.id
                    ? "bg-apple-purple/15 border-apple-purple/50 text-apple-purple font-semibold"
                    : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
                }`}
              >
                {ft.label}
              </button>
            ))}
          </div>
        </div>

        {filterType === "ema" ? (
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-medium text-apple-muted">Smoothing Alpha (α)</label>
              <span className="text-[11px] font-mono text-apple-purple font-semibold">{alpha.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.01"
              max="1.0"
              step="0.01"
              value={alpha}
              onChange={(e) => updateNodeData(id, { alpha: parseFloat(e.target.value) || 0.2 })}
              className="w-full accent-apple-purple bg-apple-bg rounded cursor-pointer"
            />
            <div className="text-[9px] text-apple-muted mt-0.5 text-right font-mono">
              {getEmaLabel(alpha)}
            </div>
          </div>
        ) : (
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Window Size (Samples)</label>
            <input
              type="number"
              min="2"
              max="32"
              step="1"
              value={windowSize}
              onChange={(e) => updateNodeData(id, { windowSize: parseInt(e.target.value, 10) || 5 })}
              className="studio-input w-full font-mono"
            />
            <div className="text-[9px] text-apple-muted mt-0.5">
              {filterType === "median"
                ? "Window elements sorted for spike rejection (2-32)."
                : "Moving average circular buffer depth (2-32)."}
            </div>
          </div>
        )}

        <div className="pt-1.5 border-t border-apple-borderSubtle flex items-center justify-between text-[9px] text-apple-muted font-mono">
          <span>In: <span className="text-apple-amber">in</span> (num)</span>
          <span>Out: <span className="text-apple-amber">out</span> (num)</span>
        </div>
      </div>
    </BaseNode>
  );
};
