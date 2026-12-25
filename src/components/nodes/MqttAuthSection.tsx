import React, { useState } from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export interface MqttAuthSectionProps {
  id: string;
  data: FlowNodeData;
  isTlsNode?: boolean;
}

export function getMqttStatusBadge(data: FlowNodeData, isTls = false): { label: string; className: string } {
  const hasAuth = Boolean(data.mqttUsername?.trim());
  if (isTls) {
    if (hasAuth) {
      return {
        label: "🛡️ TLS • 🔑 Auth",
        className: "bg-apple-teal/15 text-apple-teal border-apple-teal/40",
      };
    }
    return {
      label: "🛡️ TLS Encrypted",
      className: "bg-apple-teal/10 text-apple-teal border-apple-teal/30",
    };
  }
  if (hasAuth) {
    return {
      label: "🔑 Authenticated",
      className: "bg-apple-green/10 text-apple-green border-apple-green/30",
    };
  }
  return {
    label: "🔓 Anonymous",
    className: "bg-apple-surface text-apple-muted border-apple-border",
  };
}

export const MqttAuthSection: React.FC<MqttAuthSectionProps> = ({ id, data, isTlsNode = false }) => {
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const [isOpen, setIsOpen] = useState(Boolean(data.mqttUsername || data.mqttPassword || data.clientId));
  const [showPassword, setShowPassword] = useState(false);

  const currentPort = isTlsNode ? (data.tlsPort ?? data.port ?? 8883) : (data.port ?? 1883);
  const statusBadge = getMqttStatusBadge(data, isTlsNode);

  const presets = isTlsNode
    ? [
        { port: 8883, label: "8883 TLS" },
        { port: 8884, label: "8884 TLS" },
      ]
    : [
        { port: 1883, label: "1883 Plain" },
        { port: 8883, label: "8883 Secure" },
      ];

  return (
    <div className="space-y-2 pt-1 border-t border-apple-border/40">
      {/* Port Preset Quick Select */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-apple-muted font-medium">Port Presets:</span>
        <div className="flex items-center gap-1">
          {presets.map((p) => {
            const isActive = currentPort === p.port;
            return (
              <button
                key={p.port}
                type="button"
                onClick={() => {
                  if (isTlsNode) {
                    updateNodeData(id, { tlsPort: p.port, port: p.port });
                  } else {
                    updateNodeData(id, { port: p.port });
                  }
                }}
                className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-all ${
                  isActive
                    ? "bg-apple-green/15 text-apple-green border-apple-green/50 font-semibold"
                    : "bg-apple-surface text-apple-muted border-apple-border hover:border-apple-muted/50"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Authentication Drawer */}
      <div>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center justify-between w-full py-1 text-[11px] font-medium text-apple-muted hover:text-apple-text transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <ChevronDown
              size={12}
              className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
            />
            <span>Credentials & Session</span>
          </span>
          <span className={`text-[9px] px-1.5 py-0.5 rounded border font-mono font-medium ${statusBadge.className}`}>
            {statusBadge.label}
          </span>
        </button>

        {isOpen && (
          <div className="space-y-2 mt-1.5 pt-1.5 border-t border-apple-border/30">
            <div>
              <label className="text-[10px] font-medium text-apple-muted block mb-1">
                Username <span className="text-apple-muted/60">(Optional)</span>
              </label>
              <input
                type="text"
                value={data.mqttUsername ?? ""}
                onChange={(e) => updateNodeData(id, { mqttUsername: e.target.value })}
                placeholder="e.g. device_01"
                className="w-full bg-apple-surface border border-apple-border rounded-lg px-2.5 py-1 text-xs text-apple-text placeholder:text-apple-muted/40 focus:outline-none focus:border-apple-green font-mono"
              />
            </div>

            <div>
              <label className="text-[10px] font-medium text-apple-muted block mb-1">
                Password <span className="text-apple-muted/60">(Optional)</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={data.mqttPassword ?? ""}
                  onChange={(e) => updateNodeData(id, { mqttPassword: e.target.value })}
                  placeholder="Broker password / token"
                  className="w-full bg-apple-surface border border-apple-border rounded-lg pl-2.5 pr-8 py-1 text-xs text-apple-text placeholder:text-apple-muted/40 focus:outline-none focus:border-apple-green font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-apple-muted hover:text-apple-text transition-colors p-0.5"
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="text-[10px] font-medium text-apple-muted block mb-1">
                  Client ID <span className="text-apple-muted/60">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={data.clientId ?? ""}
                  onChange={(e) => updateNodeData(id, { clientId: e.target.value })}
                  placeholder="Auto-generated"
                  className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text placeholder:text-apple-muted/40 focus:outline-none focus:border-apple-green font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-medium text-apple-muted block mb-1">
                  Keep-Alive (s)
                </label>
                <input
                  type="number"
                  value={data.keepAlive ?? 60}
                  onChange={(e) => updateNodeData(id, { keepAlive: parseInt(e.target.value) || 60 })}
                  placeholder="60"
                  className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
