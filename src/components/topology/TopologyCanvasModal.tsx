import React, { useState, useEffect } from "react";
import {
  X,
  Network,
  Plus,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Radio,
  Globe,
  Cable,
  Trash2,
  ExternalLink,
} from "lucide-react";
import type { TopologyBundle, DeviceNode, ProtocolType } from "../../types/topology";
import {
  createDefaultTopology,
  validateTopology,
  exportTopologyBundle,
  importTopologyBundle,
} from "./topologyUtils";
import { useFlowStore } from "../../store/useFlowStore";
import { useDialogStore } from "../../store/useDialogStore";

interface TopologyCanvasModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TopologyCanvasModal: React.FC<TopologyCanvasModalProps> = ({ isOpen, onClose }) => {
  const [bundle, setBundle] = useState<TopologyBundle>(createDefaultTopology);
  const [validationReport, setValidationReport] = useState<{ isValid: boolean; diagnostics: string[] } | null>(null);
  const showToast = useDialogStore((s) => s.showToast);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddDevice = () => {
    const id = `dev-${Date.now().toString(36)}`;
    const newDevice: DeviceNode = {
      id,
      name: `Device Node ${bundle.devices.length + 1}`,
      targetId: "esp32",
      role: "sensor_node",
      flowGraph: { targetId: "esp32", nodes: [], edges: [] },
      position: {
        x: 150 + ((bundle.devices.length * 80) % 400),
        y: 200 + ((bundle.devices.length * 50) % 250),
      },
    };
    setBundle((prev) => ({ ...prev, devices: [...prev.devices, newDevice] }));
  };

  const handleDeleteDevice = (id: string) => {
    setBundle((prev) => ({
      ...prev,
      devices: prev.devices.filter((d) => d.id !== id),
      links: prev.links.filter((l) => l.sourceDeviceId !== id && l.targetDeviceId !== id),
    }));
  };

  const handleValidate = () => {
    const rep = validateTopology(bundle);
    setValidationReport(rep);
    if (rep.isValid) {
      showToast("Topology validation passed: all inter-device links are compatible.", "success");
    }
  };

  const handleExport = () => {
    const jsonStr = exportTopologyBundle(bundle);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bundle.name.toLowerCase().replace(/\s+/g, "_")}.etopology`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const imported = importTopologyBundle(text);
        setBundle(imported);
        setValidationReport(null);
        showToast(`Loaded topology "${imported.name}" with ${imported.devices.length} devices.`, "success");
      } catch (err: unknown) {
        showToast(
          `Failed to import topology bundle: ${err instanceof Error ? err.message : String(err)}`,
          "error"
        );
      }
    };
    reader.readAsText(file);
  };

  const handleLoadDeviceFlow = (device: DeviceNode) => {
    useFlowStore.setState({
      nodes: device.flowGraph.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position || { x: 100, y: 100 },
        data: n.data,
      })),
      edges: device.flowGraph.edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        animated: e.animated ?? true,
      })),
      selectedTargetId: device.targetId,
    });
    showToast(`Loaded sub-flow for "${device.name}" (${device.targetId}) into canvas.`, "success");
    onClose();
  };

  const getProtocolBadge = (protocol: ProtocolType) => {
    switch (protocol) {
      case "esp_now":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-apple-amber/15 text-apple-amber border border-apple-amber/35 flex items-center gap-1">
            <Radio size={11} /> ESP-NOW
          </span>
        );
      case "mqtt":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-apple-teal/15 text-apple-teal border border-apple-teal/35 flex items-center gap-1">
            <Globe size={11} /> MQTT
          </span>
        );
      case "uart":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-apple-green/15 text-apple-green border border-apple-green/35 flex items-center gap-1">
            <Cable size={11} /> UART
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-apple-card text-apple-text border border-apple-border">
            {protocol.toUpperCase()}
          </span>
        );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Device Topology Studio"
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-6xl h-[84vh]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-apple-green/15 border border-apple-green/30 text-apple-green shrink-0">
              <Network size={16} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-apple-text truncate">{bundle.name}</h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-apple-blue/15 text-apple-blue border border-apple-blue/30 shrink-0">
                  .etopology
                </span>
              </div>
              <p className="text-[11px] text-apple-muted truncate">
                {bundle.description || "Multi-MCU Industrial Topology"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={handleAddDevice} className="studio-btn-secondary">
              <Plus size={13} className="text-apple-blue" /> Add MCU
            </button>
            <button type="button" onClick={handleValidate} className="studio-btn-secondary">
              <CheckCircle2 size={13} className="text-apple-green" /> Validate
            </button>
            <button type="button" onClick={handleExport} className="studio-btn-secondary">
              <Download size={13} /> Export
            </button>
            <label className="studio-btn-secondary cursor-pointer">
              <Upload size={13} /> Import
              <input type="file" accept=".etopology,.json" onChange={handleImport} className="hidden" />
            </label>
            <button type="button" onClick={onClose} aria-label="Close topology modal" className="studio-icon-btn ml-1">
              <X size={15} />
            </button>
          </div>
        </div>

        {validationReport && !validationReport.isValid && (
          <div className="px-5 py-2.5 bg-apple-red/10 border-b border-apple-red/30 text-xs text-apple-red space-y-1 shrink-0">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle size={14} className="shrink-0" />
              <span>Topology Compatibility Errors:</span>
            </div>
            <ul className="list-disc pl-6 space-y-0.5">
              {validationReport.diagnostics.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex-1 bg-apple-bg overflow-hidden flex flex-col p-5">
          <div className="mb-4 flex items-center justify-between text-xs text-apple-muted border-b border-apple-border pb-2 font-mono">
            <span>Devices: {bundle.devices.length}</span>
            <span>Inter-Device Links: {bundle.links.length}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 overflow-y-auto pr-1">
            {bundle.devices.map((device) => (
              <div
                key={device.id}
                className="p-4 bg-apple-surface border border-apple-border rounded-xl hover:border-apple-borderStrong transition-colors flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Cpu size={14} className="text-apple-blue shrink-0" />
                      <h3 className="font-semibold text-sm text-apple-text truncate">{device.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteDevice(device.id)}
                      aria-label={`Remove ${device.name}`}
                      className="text-apple-muted hover:text-apple-red p-1 rounded transition-colors shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-apple-card border border-apple-border text-apple-text uppercase">
                      {device.targetId}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-apple-blue/15 text-apple-blue border border-apple-blue/30 uppercase">
                      {device.role.replace("_", " ")}
                    </span>
                  </div>
                  {device.ipAddress && (
                    <div className="text-[11px] text-apple-muted font-mono">IP: {device.ipAddress}</div>
                  )}
                  {device.macAddress && (
                    <div className="text-[11px] text-apple-muted font-mono">MAC: {device.macAddress}</div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-apple-border flex items-center justify-between">
                  <span className="text-[11px] text-apple-muted font-mono">
                    {device.flowGraph.nodes.length} nodes
                  </span>
                  <button
                    type="button"
                    onClick={() => handleLoadDeviceFlow(device)}
                    className="studio-btn-primary py-1 px-2.5"
                  >
                    <ExternalLink size={12} /> Edit Flow
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 border-t border-apple-border pt-4 shrink-0">
            <h4 className="text-xs font-semibold text-apple-text mb-2.5">
              Configured Communication Bridges
            </h4>
            <div className="flex flex-wrap gap-2">
              {bundle.links.map((link) => {
                const src = bundle.devices.find((d) => d.id === link.sourceDeviceId)?.name || link.sourceDeviceId;
                const dst = bundle.devices.find((d) => d.id === link.targetDeviceId)?.name || link.targetDeviceId;
                return (
                  <div
                    key={link.id}
                    className="flex items-center gap-2 px-3 py-1.5 bg-apple-surface border border-apple-border rounded-lg text-xs"
                  >
                    <span className="text-apple-text font-medium">{src}</span>
                    <span className="text-apple-muted">↔</span>
                    <span className="text-apple-text font-medium">{dst}</span>
                    <span className="ml-1">{getProtocolBadge(link.protocol)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
