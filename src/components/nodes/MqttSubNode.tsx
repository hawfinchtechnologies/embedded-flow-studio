import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { CloudDownload } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { MqttAuthSection } from "./MqttAuthSection";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const MqttSubNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "MQTT Subscriber"}
      subtitle={nodeData.topic ? `Topic: ${nodeData.topic}` : "No topic configured"}
      category="cloud"
      icon={<CloudDownload size={14} className="text-apple-green" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Broker Host</label>
            <input
              type="text"
              value={nodeData.broker ?? "broker.emqx.io"}
              onChange={(e) => updateNodeData(id, { broker: e.target.value })}
              placeholder="broker.emqx.io"
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Port</label>
            <input
              type="number"
              value={nodeData.port ?? 1883}
              onChange={(e) => updateNodeData(id, { port: parseInt(e.target.value) || 1883 })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
            />
          </div>
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Topic Subscription</label>
          <input
            type="text"
            value={nodeData.topic ?? "factory/fan/speed"}
            onChange={(e) => updateNodeData(id, { topic: e.target.value })}
            placeholder="factory/fan/speed"
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2.5 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
          />
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">QoS Level</label>
          <div className="grid grid-cols-3 gap-1">
            {[0, 1, 2].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => updateNodeData(id, { qos: q })}
                className={`py-0.5 text-[10px] font-medium rounded border transition-all ${
                  (nodeData.qos ?? 0) === q
                    ? "bg-apple-green/20 border-apple-green/50 text-apple-green"
                    : "bg-apple-surface border-apple-border text-apple-muted hover:border-apple-muted/50"
                }`}
              >
                QoS {q}
              </button>
            ))}
          </div>
        </div>

        <MqttAuthSection id={id} data={nodeData} />

        {/* Port Labels Info */}
        <div className="pt-2 border-t border-apple-border/40 flex flex-col gap-1 text-[10px] text-apple-muted font-mono">
          <div className="flex items-center justify-between">
            <span className="text-[#30D158] font-semibold">● payload</span>
            <span className="text-apple-muted">string output</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#BF5AF2] font-semibold">● trigger</span>
            <span className="text-apple-muted">event pulse</span>
          </div>
        </div>
      </div>

      <TypedHandle
        type="source"
        position={Position.Right}
        id="payload"
        dataType="string"
        label="Payload"
        style={{ top: "72%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="trigger"
        dataType="trigger"
        label="Trigger"
        style={{ top: "86%" }}
      />
    </BaseNode>
  );
};
