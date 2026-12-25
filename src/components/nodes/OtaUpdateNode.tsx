import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { CloudUpload } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

export const OtaUpdateNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const validationReport = useFlowStore((s) => s.validationReport);
  const profile = getTargetProfile(selectedTargetId);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  const defaultPort = profile.isEsp8266 ? 8266 : 3232;
  const otaMode = nodeData.otaMode ?? "arduino_ota";
  const otaPort = nodeData.otaPort ?? defaultPort;
  const otaPassword = nodeData.otaPassword ?? (profile.isEsp8266 ? "esp8266-flow-admin" : "esp32-flow-admin");
  const httpEndpoint = nodeData.httpEndpoint ?? "http://192.168.1.100:8080/firmware.bin";
  const caCert = nodeData.caCert ?? "";
  const isHttpsEndpoint =
    otaMode === "http_ota" && httpEndpoint.trim().toLowerCase().startsWith("https://");

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "OTA Firmware Update"}
      subtitle={`${otaMode === "arduino_ota" ? "ArduinoOTA" : "HTTPUpdate"} • Port ${otaPort}`}
      category="cloud"
      icon={<CloudUpload size={14} className="text-apple-teal" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="trigger"
        dataType="trigger"
        label="check pulse"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="status"
        dataType="string"
        label="ota status"
        style={{ top: "50%" }}
      />

      <div className="space-y-2 text-xs">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Update Protocol</label>
          <select
            value={otaMode}
            onChange={(e) => updateNodeData(id, { otaMode: e.target.value as "arduino_ota" | "http_ota" })}
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
          >
            <option value="arduino_ota">Local LAN (ArduinoOTA mDNS)</option>
            <option value="http_ota">HTTP / Cloud Manifest (HTTPUpdate)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">
              OTA Port (default {defaultPort})
            </label>
            <input
              type="number"
              min={1024}
              max={65535}
              value={otaPort}
              onChange={(e) => updateNodeData(id, { otaPort: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Auth Password</label>
            <input
              type="password"
              value={otaPassword}
              onChange={(e) => updateNodeData(id, { otaPassword: e.target.value })}
              placeholder="Authorization password"
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            />
          </div>
        </div>

        {otaMode === "http_ota" && (
          <div className="space-y-2">
            <div>
              <label className="text-[10px] font-medium text-apple-muted block mb-1">Binary URL Endpoint</label>
              <input
                type="text"
                value={httpEndpoint}
                onChange={(e) => updateNodeData(id, { httpEndpoint: e.target.value })}
                placeholder="https://server/firmware.bin"
                className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
              />
            </div>

            {isHttpsEndpoint && (
              <div>
                <label
                  htmlFor={`ota-ca-${id}`}
                  className="text-[10px] font-medium text-apple-muted block mb-1"
                >
                  Root CA Certificate (PEM, optional -- recommended for HTTPS)
                </label>
                <textarea
                  id={`ota-ca-${id}`}
                  rows={3}
                  value={caCert}
                  onChange={(e) => updateNodeData(id, { caCert: e.target.value })}
                  placeholder="-----BEGIN CERTIFICATE-----"
                  className="w-full font-mono bg-apple-surface border border-apple-border rounded-lg p-1.5 text-[10px] text-apple-text focus:outline-none"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </BaseNode>
  );
};
