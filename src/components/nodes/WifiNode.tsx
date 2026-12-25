import React, { useState } from "react";
import { type NodeProps } from "@xyflow/react";
import { Wifi, Eye, EyeOff } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const WifiNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Wi-Fi Station"}
      subtitle={nodeData.ssid || "Not Configured"}
      category="network"
      icon={<Wifi size={14} className="text-apple-teal" />}
    >
      <div className="space-y-2">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">SSID Network Name</label>
          <input
            type="text"
            value={nodeData.ssid ?? ""}
            onChange={(e) => updateNodeData(id, { ssid: e.target.value })}
            placeholder="WiFi_SSID_2.4GHz"
            className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-teal font-mono"
          />
        </div>

        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Wi-Fi Password</label>
          <div className="relative flex items-center">
            <input
              type={showPassword ? "text" : "password"}
              value={nodeData.password ?? ""}
              onChange={(e) => updateNodeData(id, { password: e.target.value })}
              placeholder="WPA2/WPA3 Key"
              className="w-full bg-apple-surface border border-white/10 rounded-lg pl-2.5 pr-8 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-teal font-mono"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2 text-apple-muted hover:text-apple-text transition-colors"
            >
              {showPassword ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
