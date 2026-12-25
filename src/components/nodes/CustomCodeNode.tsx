import React, { useMemo } from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Code2, CheckCircle2, AlertTriangle } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";
import { DEFAULT_CUSTOM_CODE_SNIPPET } from "../../store/flowDefaults";
import { validateCodeSnippet } from "../../services/codegen/custom_code";

export const CustomCodeNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const snippet = nodeData.codeSnippet ?? DEFAULT_CUSTOM_CODE_SNIPPET;
  const returnType = nodeData.returnType ?? "float";

  const syntax = useMemo(() => validateCodeSnippet(snippet), [snippet]);
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const outDataType = returnType === "string" ? "string" : returnType === "bool" ? "digital" : "analog";

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Custom Logic"}
      subtitle={`Returns: ${returnType}`}
      category="logic"
      icon={<Code2 size={14} className="text-apple-purple" />}
      warning={diag?.severity === "WARNING" ? diag.message : !syntax.isValid ? syntax.error : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="payload"
        dataType="string"
        label="payload (str)"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="in_val"
        dataType="analog"
        label="in_val (float)"
        style={{ top: "60%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="out"
        dataType={outDataType}
        label={`out (${returnType})`}
        style={{ top: "50%" }}
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-medium text-apple-muted">Return Type</label>
          <div className="flex items-center gap-1">
            {(["float", "int", "bool", "string"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => updateNodeData(id, { returnType: t })}
                className={`px-1.5 py-0.5 text-[9px] font-mono rounded border transition-colors ${
                  returnType === t
                    ? "bg-apple-purple/15 border-apple-purple/50 text-apple-purple font-semibold"
                    : "bg-apple-bg border-apple-border text-apple-muted hover:text-apple-text hover:border-apple-borderStrong"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] text-apple-muted font-mono">Transform C++ Logic</span>
            <div className="flex items-center gap-1 text-[9px] font-mono">
              {syntax.isValid ? (
                <span className="text-apple-green flex items-center gap-0.5">
                  <CheckCircle2 size={10} /> Valid
                </span>
              ) : (
                <span className="text-apple-amber flex items-center gap-0.5" title={syntax.error}>
                  <AlertTriangle size={10} /> {syntax.error}
                </span>
              )}
            </div>
          </div>
          <textarea
            value={snippet}
            onChange={(e) => updateNodeData(id, { codeSnippet: e.target.value })}
            rows={4}
            spellCheck={false}
            className="studio-input w-full p-2 text-[11px] font-mono leading-relaxed resize-none"
          />
        </div>

        <div className="pt-1.5 border-t border-apple-borderSubtle flex items-center justify-between text-[9px] text-apple-muted font-mono">
          <span>In: <span className="text-apple-green">payload</span>, <span className="text-apple-amber">in_val</span></span>
          <span>Out: <span className="text-apple-purple font-semibold">{returnType}</span></span>
        </div>
      </div>
    </BaseNode>
  );
};
