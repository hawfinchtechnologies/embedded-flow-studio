import React, { useState } from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { ShieldCheck, ChevronDown, ChevronUp } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { MqttAuthSection } from "./MqttAuthSection";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

export const MqttTlsNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const validationReport = useFlowStore((s) => s.validationReport);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);
  const [showCerts, setShowCerts] = useState(false);

  const broker = nodeData.broker ?? "a1b2c3d4.iot.us-east-1.amazonaws.com";
  const tlsPort = nodeData.tlsPort ?? nodeData.port ?? 8883;
  const topic = nodeData.topic ?? "factory/edge/telemetry";
  const qos = nodeData.qos ?? 1;
  const caCert = nodeData.caCert ?? "-----BEGIN CERTIFICATE-----\nMIIDQTCCAimgAwIBAgITBmyfz5m/jAo54vB4ikPmljZbyjANBgkqhkiG9w0BAQsF\n-----END CERTIFICATE-----";
  const clientCert = nodeData.clientCert ?? "";
  const clientKey = nodeData.clientKey ?? "";

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "Enterprise TLS MQTT"}
      subtitle={`${broker.slice(0, 18)}... • Port ${tlsPort}`}
      category="cloud"
      icon={<ShieldCheck size={14} className="text-apple-teal" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="payload"
        dataType="string"
        label="payload to publish"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="target"
        position={Position.Left}
        id="trigger"
        dataType="trigger"
        label="publish trigger"
        style={{ top: "65%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="received"
        dataType="string"
        label="subscribed payload"
        style={{ top: "50%" }}
      />

      <div className="space-y-2 text-xs">
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Broker Host</label>
            <input
              type="text"
              value={broker}
              onChange={(e) => updateNodeData(id, { broker: e.target.value })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Port</label>
            <input
              type="number"
              value={tlsPort}
              onChange={(e) => updateNodeData(id, { tlsPort: Number(e.target.value), port: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Topic</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => updateNodeData(id, { topic: e.target.value })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">QoS</label>
            <select
              value={qos}
              onChange={(e) => updateNodeData(id, { qos: Number(e.target.value) as 0 | 1 | 2 })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-green font-mono"
            >
              <option value={0}>0: At most once</option>
              <option value={1}>1: At least once</option>
              <option value={2}>2: Exactly once</option>
            </select>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowCerts(!showCerts)}
            className="flex items-center justify-between w-full py-1 text-[11px] font-medium text-apple-muted hover:text-apple-text border-t border-apple-border/50 pt-1.5 transition-colors"
          >
            <span>X.509 Certificates ({clientCert ? "Mutual mTLS" : "Server Auth"})</span>
            {showCerts ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>

          {showCerts && (
            <div className="space-y-2 mt-1.5 pt-1">
              <div>
                <label className="text-[9px] font-medium text-apple-muted block mb-0.5">Root CA Certificate (PEM)</label>
                <textarea
                  rows={2}
                  value={caCert}
                  onChange={(e) => updateNodeData(id, { caCert: e.target.value })}
                  placeholder="-----BEGIN CERTIFICATE-----"
                  className="w-full font-mono bg-apple-surface border border-apple-border rounded-md p-1 text-[10px] text-apple-text focus:outline-none focus:border-apple-green"
                />
              </div>
              <div>
                <label className="text-[9px] font-medium text-apple-muted block mb-0.5">Client Certificate (PEM, Optional)</label>
                <textarea
                  rows={2}
                  value={clientCert}
                  onChange={(e) => updateNodeData(id, { clientCert: e.target.value })}
                  placeholder="-----BEGIN CERTIFICATE-----"
                  className="w-full font-mono bg-apple-surface border border-apple-border rounded-md p-1 text-[10px] text-apple-text focus:outline-none focus:border-apple-green"
                />
              </div>
              <div>
                <label className="text-[9px] font-medium text-apple-muted block mb-0.5">Client Private Key (PEM, Optional)</label>
                <textarea
                  rows={2}
                  value={clientKey}
                  onChange={(e) => updateNodeData(id, { clientKey: e.target.value })}
                  placeholder="-----BEGIN RSA PRIVATE KEY-----"
                  className="w-full font-mono bg-apple-surface border border-apple-border rounded-md p-1 text-[10px] text-apple-text focus:outline-none focus:border-apple-green"
                />
              </div>
            </div>
          )}
        </div>

        <MqttAuthSection id={id} data={nodeData} isTlsNode={true} />
      </div>
    </BaseNode>
  );
};
