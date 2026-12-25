import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { CloudUpload } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { MqttAuthSection } from "./MqttAuthSection";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const MqttPubNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);
  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "MQTT Publisher"}
      subtitle={nodeData.topic || "esp32/telemetry"}
      category="cloud"
      icon={<CloudUpload size={14} className="text-apple-green" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="payload"
        className="!w-3 !h-3 !bg-apple-green !border-2 !border-apple-bg transition-transform hover:scale-125"
      />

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
          <label className="text-[10px] font-medium text-apple-muted block mb-1">MQTT Topic</label>
          <input
            type="text"
            value={nodeData.topic ?? "esp32/stats"}
            onChange={(e) => updateNodeData(id, { topic: e.target.value })}
            placeholder="esp32/stats"
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2.5 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
          />
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Quality of Service</label>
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
      </div>
    </BaseNode>
  );
};
