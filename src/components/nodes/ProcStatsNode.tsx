import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Activity, Thermometer, Database, Clock } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

export const ProcStatsNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const hasTempSensor = profile.hasInternalTempSensor;

  const intervalMs = nodeData.intervalMs ?? 2000;
  const includeTemp = hasTempSensor && (nodeData.includeTemp ?? true);
  const includeHeap = nodeData.includeHeap ?? true;
  const includeUptime = nodeData.includeUptime ?? true;

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Processor Telemetry"}
      subtitle={`Interval: ${intervalMs}ms`}
      category="logic"
      icon={<Activity size={14} className="text-apple-purple" />}
    >
      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">
            Telemetry Interval (ms)
          </label>
          <input
            type="number"
            min="200"
            max="60000"
            step="100"
            value={intervalMs}
            onChange={(e) => updateNodeData(id, { intervalMs: parseInt(e.target.value) || 1000 })}
            className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-purple font-mono"
          />
        </div>

        {/* Metric Toggles */}
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">
            Metrics Included
          </label>
          <div className="space-y-1 bg-apple-surface/60 p-2 rounded-lg border border-white/5 text-[11px]">
            <label
              className={`flex items-center justify-between group ${
                hasTempSensor ? "cursor-pointer" : "opacity-55 cursor-not-allowed"
              }`}
              title={hasTempSensor ? undefined : "Not available on ESP8266"}
            >
              <span className="flex items-center gap-1.5 text-apple-text group-hover:text-apple-purple transition-colors">
                <Thermometer size={12} className="text-apple-red" />
                <span>
                  CPU Temperature (°C)
                  {!hasTempSensor && (
                    <span className="block text-[9px] text-apple-muted">Not available on ESP8266</span>
                  )}
                </span>
              </span>
              <input
                type="checkbox"
                aria-label="CPU Temperature"
                disabled={!hasTempSensor}
                checked={includeTemp}
                onChange={(e) => updateNodeData(id, { includeTemp: e.target.checked })}
                className="rounded border-white/20 bg-apple-card text-apple-purple focus:ring-0 disabled:cursor-not-allowed"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer group">
              <span className="flex items-center gap-1.5 text-apple-text group-hover:text-apple-purple transition-colors">
                <Database size={12} className="text-apple-blue" /> Free Heap Memory
              </span>
              <input
                type="checkbox"
                checked={includeHeap}
                onChange={(e) => updateNodeData(id, { includeHeap: e.target.checked })}
                className="rounded border-white/20 bg-apple-card text-apple-purple focus:ring-0"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer group">
              <span className="flex items-center gap-1.5 text-apple-text group-hover:text-apple-purple transition-colors">
                <Clock size={12} className="text-apple-amber" /> System Uptime & Freq
              </span>
              <input
                type="checkbox"
                checked={includeUptime}
                onChange={(e) => updateNodeData(id, { includeUptime: e.target.checked })}
                className="rounded border-white/20 bg-apple-card text-apple-purple focus:ring-0"
              />
            </label>
          </div>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="stats"
        className="!w-3 !h-3 !bg-apple-purple !border-2 !border-apple-bg transition-transform hover:scale-125"
      />
    </BaseNode>
  );
};
