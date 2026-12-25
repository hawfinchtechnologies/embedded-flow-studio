import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Radio, Zap } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const EspNowNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);

  const role = nodeData.espNowRole ?? "both";
  const peerMac = nodeData.peerMac ?? "FF:FF:FF:FF:FF:FF";
  const channel = nodeData.channel ?? 1;

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "ESP-NOW Wireless"}
      subtitle={`${role.toUpperCase()} (P2P <3ms latency)`}
      category="network"
      icon={<Radio size={14} />}
    >
      {/* Input handle to transmit */}
      <Handle
        type="target"
        position={Position.Left}
        id="payload"
        className="!w-3 !h-3 !bg-apple-teal !border-2 !border-apple-bg transition-transform hover:scale-125"
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Operating Role</label>
          <div className="grid grid-cols-3 gap-1">
            {(["sender", "receiver", "both"] as const).map((r) => (
              <button
                key={r}
                onClick={() => updateNodeData(id, { espNowRole: r })}
                className={`py-1 text-[10px] font-semibold rounded border transition-all ${
                  role === r
                    ? "bg-apple-teal/20 border-apple-teal/50 text-apple-teal"
                    : "bg-apple-surface border-white/5 text-apple-muted hover:border-white/15"
                }`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex justify-between items-center text-[10px] text-apple-muted mb-1">
            <span>Target Peer MAC</span>
            <span className="font-mono text-apple-teal text-[9px]">
              {peerMac === "FF:FF:FF:FF:FF:FF" ? "BROADCAST" : "UNICAST"}
            </span>
          </div>
          <input
            type="text"
            value={peerMac}
            onChange={(e) => updateNodeData(id, { peerMac: e.target.value.toUpperCase() })}
            placeholder="FF:FF:FF:FF:FF:FF"
            className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-apple-text focus:outline-none focus:border-apple-teal font-mono uppercase"
          />
        </div>

        <div>
          <div className="flex justify-between items-center text-[10px] text-apple-muted mb-1">
            <span>2.4GHz RF Channel</span>
            <span className="font-mono text-apple-teal font-semibold">Ch {channel}</span>
          </div>
          <input
            type="range"
            min="1"
            max="13"
            value={channel}
            onChange={(e) => updateNodeData(id, { channel: Number(e.target.value) })}
            className="w-full accent-apple-teal cursor-pointer h-1.5 bg-apple-surface rounded-lg appearance-none"
          />
        </div>

        <div className="text-[10px] text-apple-muted flex items-center gap-1 bg-white/[0.02] p-1.5 rounded border border-white/5 font-sans">
          <Zap size={11} className="text-apple-teal flex-shrink-0" />
          <span>No Wi-Fi router needed. Direct silicon-to-silicon packets.</span>
        </div>
      </div>

      {/* Output handle for incoming packets */}
      <Handle
        type="source"
        position={Position.Right}
        id="received"
        className="!w-3 !h-3 !bg-apple-teal !border-2 !border-apple-bg transition-transform hover:scale-125"
      />
    </BaseNode>
  );
};
