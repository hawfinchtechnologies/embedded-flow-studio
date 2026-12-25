import React, { useRef } from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Braces, Plus } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const StringFormatNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const inputCount = Math.max(1, Math.min(4, nodeData.inputCount ?? 2));
  const template = nodeData.template ?? '{"sensor_val":{{slot_0}}}';
  const precision = nodeData.precision ?? 2;

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const insertPlaceholder = (slotIdx: number) => {
    const placeholder = `{{slot_${slotIdx}}}`;
    const textarea = textareaRef.current;
    if (!textarea) {
      updateNodeData(id, { template: template + placeholder });
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextVal = template.substring(0, start) + placeholder + template.substring(end);
    updateNodeData(id, { template: nextVal });
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + placeholder.length, start + placeholder.length);
    }, 0);
  };

  const getSlotTopOffset = (idx: number, count: number) => {
    if (count === 1) return "50%";
    const step = 60 / (count - 1);
    return `${20 + idx * step}%`;
  };

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "String Formatter"}
      subtitle={`${inputCount} slot${inputCount > 1 ? "s" : ""} • %0.${precision}f`}
      category="logic"
      icon={<Braces size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      {Array.from({ length: inputCount }).map((_, idx) => (
        <TypedHandle
          key={`slot_${idx}`}
          type="target"
          position={Position.Left}
          id={`slot_${idx}`}
          dataType="analog"
          label={`slot_${idx} (signal)`}
          style={{ top: getSlotTopOffset(idx, inputCount) }}
        />
      ))}

      <TypedHandle
        type="source"
        position={Position.Right}
        id="out"
        dataType="string"
        label="out (formatted text)"
        style={{ top: "50%" }}
      />

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-medium text-apple-muted">Input Sockets</label>
          <div className="flex gap-1">
            {[1, 2, 3, 4].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => updateNodeData(id, { inputCount: cnt })}
                className={`w-6 h-6 text-[11px] font-mono font-semibold rounded-md border transition-colors ${
                  inputCount === cnt
                    ? "bg-apple-purple/15 border-apple-purple/50 text-apple-purple"
                    : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
                }`}
              >
                {cnt}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] font-medium text-apple-muted">Template Format</label>
            <div className="flex gap-1">
              {Array.from({ length: inputCount }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => insertPlaceholder(idx)}
                  className="flex items-center gap-0.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-apple-purple/15 text-apple-purple hover:bg-apple-purple/25 border border-apple-purple/30"
                  title={`Insert {{slot_${idx}}}`}
                >
                  <Plus size={9} /> slot_{idx}
                </button>
              ))}
            </div>
          </div>
          <textarea
            ref={textareaRef}
            rows={2}
            value={template}
            onChange={(e) => updateNodeData(id, { template: e.target.value })}
            className="studio-input w-full p-2 font-mono resize-none"
            placeholder='{"val":{{slot_0}}}'
          />
        </div>

        <div className="flex items-center justify-between">
          <label className="text-[10px] font-medium text-apple-muted">Float Precision</label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min="0"
              max="6"
              value={precision}
              onChange={(e) => updateNodeData(id, { precision: parseInt(e.target.value, 10) || 0 })}
              className="studio-input w-14 py-1 px-2 font-mono text-center"
            />
            <span className="text-[10px] text-apple-muted font-mono">decimals</span>
          </div>
        </div>

        <div className="pt-1.5 border-t border-apple-borderSubtle space-y-1">
          <div className="flex items-center justify-between text-[9px] text-apple-muted font-mono">
            <span>In: <span className="text-apple-amber">slot_0..{inputCount - 1}</span></span>
            <span>Out: <span className="text-apple-green">out</span> (string)</span>
          </div>
          <div className="text-[9px] text-apple-muted italic">
            Unconnected slots default to 0.00 in generated firmware.
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
