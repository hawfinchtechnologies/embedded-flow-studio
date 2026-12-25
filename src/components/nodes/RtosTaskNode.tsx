import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Layers } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

export const RtosTaskNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const validationReport = useFlowStore((s) => s.validationReport);
  const isLocked = useFlowStore((s) => s.isLocked);
  const editableFields = useFlowStore((s) => s.editableFields);

  const profile = getTargetProfile(selectedTargetId);
  const isSingleCore = profile.coreCount === 1;
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const storedCoreId = nodeData.coreId ?? (isSingleCore ? 0 : 1);
  const hasCoreConflict = isSingleCore && nodeData.coreId !== undefined && nodeData.coreId !== 0;
  const coreId = hasCoreConflict ? storedCoreId : (isSingleCore ? 0 : storedCoreId);
  const stackSize = nodeData.stackSize ?? 4096;
  const priority = nodeData.priority ?? 1;
  const taskName = nodeData.taskName ?? "WorkerTask";
  const taskDelayMs = nodeData.taskDelayMs ?? 50;

  const isEditable = (field: string) => !isLocked || editableFields.includes(field);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "FreeRTOS Task"}
      subtitle={
        hasCoreConflict
          ? `Core ${storedCoreId} (invalid) • Prio ${priority} • ${stackSize}B`
          : `Core ${coreId} • Prio ${priority} • ${stackSize}B`
      }
      category="logic"
      icon={<Layers size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="enable"
        dataType="digital"
        label="run gate"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="tick"
        dataType="trigger"
        label="task loop pulse"
        style={{ top: "50%" }}
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Affinity</label>
          {isSingleCore ? (
            <span className="px-2 py-0.5 rounded bg-apple-blue/15 border border-apple-blue/35 text-apple-blue text-[10px] font-mono font-semibold whitespace-nowrap">
              Single-Core (Core 0)
            </span>
          ) : (
            <select
              aria-label="FreeRTOS Core Affinity"
              value={coreId}
              disabled={!isEditable("coreId")}
              onChange={(e) => updateNodeData(id, { coreId: parseInt(e.target.value, 10) })}
              className="studio-select py-0.5 px-2 text-xs font-mono"
            >
              <option value={0}>Core 0 (Protocol)</option>
              <option value={1}>Core 1 (App / Compute)</option>
            </select>
          )}
        </div>

        {hasCoreConflict && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-apple-amber/15 border border-apple-amber/40 text-apple-amber text-[10px]">
            <span>Core {storedCoreId} unsupported on {profile.displayName}.</span>
            <button
              type="button"
              disabled={!isEditable("coreId")}
              onClick={() => updateNodeData(id, { coreId: 0 })}
              className="px-1.5 py-0.5 rounded bg-apple-amber text-black font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50"
            >
              Fix -&gt; Core 0
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Task Name</label>
          <input
            type="text"
            value={taskName}
            maxLength={16}
            disabled={!isEditable("taskName")}
            onChange={(e) => updateNodeData(id, { taskName: e.target.value })}
            className="studio-input w-24 py-0.5 px-2 text-xs font-mono"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Stack Bytes</label>
          <select
            value={stackSize}
            disabled={!isEditable("stackSize")}
            onChange={(e) => updateNodeData(id, { stackSize: parseInt(e.target.value, 10) })}
            className="studio-select py-0.5 px-2 text-xs font-mono"
          >
            <option value={2048}>2048 (Minimal)</option>
            <option value={4096}>4096 (Standard)</option>
            <option value={8192}>8192 (Heavy)</option>
            <option value={16384}>16384 (TLS/JSON)</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Priority (1-24)</label>
          <input
            type="number"
            min={1}
            max={24}
            value={priority}
            disabled={!isEditable("priority")}
            onChange={(e) => updateNodeData(id, { priority: parseInt(e.target.value, 10) || 1 })}
            className="studio-input w-16 py-0.5 px-2 text-xs font-mono"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] text-apple-muted font-mono">Delay (ms)</label>
          <input
            type="number"
            min={1}
            max={60000}
            value={taskDelayMs}
            disabled={!isEditable("taskDelayMs")}
            onChange={(e) => updateNodeData(id, { taskDelayMs: parseInt(e.target.value, 10) || 10 })}
            className="studio-input w-16 py-0.5 px-2 text-xs font-mono"
          />
        </div>
      </div>
    </BaseNode>
  );
};
