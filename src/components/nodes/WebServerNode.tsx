import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Globe, LayoutDashboard } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

export const WebServerNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);

  const webPort = nodeData.webPort ?? 80;
  const defaultTitle = profile.id === "esp32" ? "ESP32 Live Studio" : `${profile.displayName} Live Studio`;
  const webTitle = nodeData.webTitle ?? defaultTitle;
  const enableRestApi = nodeData.enableRestApi ?? true;

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Embedded WebServer"}
      subtitle={`http://${profile.mdnsHost}.local:${webPort}`}
      category="cloud"
      icon={<Globe size={14} />}
    >
      {/* Input handle to receive live telemetry from canvas */}
      <Handle
        type="target"
        position={Position.Left}
        id="telemetry"
        className="!w-3 !h-3 !bg-apple-green !border-2 !border-apple-bg transition-transform hover:scale-125"
      />

      <div className="space-y-2.5">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Dashboard Header Title</label>
          <input
            type="text"
            value={webTitle}
            onChange={(e) => updateNodeData(id, { webTitle: e.target.value })}
            placeholder="ESP32 Live Studio"
            className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
          />
        </div>

        <div>
          <div className="flex justify-between items-center text-[10px] text-apple-muted mb-1">
            <span>HTTP Server Port</span>
            <span className="font-mono text-apple-green font-semibold">:{webPort}</span>
          </div>
          <input
            type="number"
            min="1"
            max="65535"
            value={webPort}
            onChange={(e) => updateNodeData(id, { webPort: Number(e.target.value) })}
            className="w-full bg-apple-surface border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
            placeholder="80"
          />
        </div>

        <div className="flex items-center justify-between p-2 rounded-lg border border-white/5 bg-apple-surface/60">
          <div>
            <span className="text-[11px] font-semibold text-apple-text block">JSON REST API</span>
            <span className="text-[9px] text-apple-muted block">Enables /api/status & /api/toggle</span>
          </div>
          <input
            type="checkbox"
            checked={enableRestApi}
            onChange={(e) => updateNodeData(id, { enableRestApi: e.target.checked })}
            className="accent-apple-green w-3.5 h-3.5 cursor-pointer"
          />
        </div>

        <div className="text-[10px] text-apple-muted flex items-center gap-1 bg-white/[0.02] p-1.5 rounded border border-white/5 font-sans">
          <LayoutDashboard size={11} className="text-apple-green flex-shrink-0" />
          <span>Serves mobile-ready responsive web UI directly from {profile.displayName} flash.</span>
        </div>
      </div>

      {/* Output handle for web button triggers */}
      <Handle
        type="source"
        position={Position.Right}
        id="web_trigger"
        className="!w-3 !h-3 !bg-apple-green !border-2 !border-apple-bg transition-transform hover:scale-125"
      />
    </BaseNode>
  );
};
