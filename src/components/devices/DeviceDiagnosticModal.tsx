import React, { useEffect } from "react";
import { X, Cpu, Usb, ShieldCheck, AlertTriangle, Activity } from "lucide-react";
import type { DiscoveredDevice, TargetDefinition } from "../../types/device";

interface DeviceDiagnosticModalProps {
  isOpen: boolean;
  onClose: () => void;
  device: DiscoveredDevice | null;
  target: TargetDefinition | null;
}

export const DeviceDiagnosticModal: React.FC<DeviceDiagnosticModalProps> = ({
  isOpen,
  onClose,
  device,
  target,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hardware Device Diagnostics"
      className="studio-modal-backdrop select-none"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-[600px] max-h-[85vh]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-apple-blue/15 text-apple-blue border border-apple-blue/30">
              <Activity size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-apple-text">Hardware Device Diagnostics</h2>
              <p className="text-[11px] text-apple-muted font-mono">
                {device ? `${device.detectedChip} [${device.portName}]` : "No Device Selected"}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close diagnostics" className="studio-icon-btn">
            <X size={15} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs font-mono">
          {!device ? (
            <div className="p-8 text-center text-apple-muted">
              <Usb size={32} className="mx-auto mb-2 opacity-40" />
              <p className="font-sans text-sm font-medium text-apple-text">
                No Microcontroller Connected
              </p>
              <p className="text-xs text-apple-muted mt-1 font-sans">
                Plug in your ESP32 or serial board via USB to inspect hardware diagnostics.
              </p>
            </div>
          ) : (
            <>
              <div>
                <div className="text-[11px] font-semibold text-apple-muted uppercase tracking-wider mb-2 flex items-center gap-1.5 font-sans">
                  <Usb size={12} className="text-apple-blue" /> Physical USB Bus Diagnostics
                </div>
                <div className="grid grid-cols-2 gap-2.5 bg-apple-card p-3 rounded-xl border border-apple-border">
                  <div>
                    <span className="text-apple-muted block text-[10px]">OS Port Path</span>
                    <span className="text-apple-text font-semibold">{device.path}</span>
                  </div>
                  <div>
                    <span className="text-apple-muted block text-[10px]">USB Hardware ID</span>
                    <span className="text-apple-blue font-semibold">
                      {device.vid || "Unknown"}:{device.pid || "Unknown"}
                    </span>
                  </div>
                  <div>
                    <span className="text-apple-muted block text-[10px]">Manufacturer</span>
                    <span className="text-apple-text">
                      {device.manufacturer || "Generic / Direct Silicon"}
                    </span>
                  </div>
                  <div>
                    <span className="text-apple-muted block text-[10px]">Hardware Serial No.</span>
                    <span className="text-apple-text">
                      {device.serialNumber || "N/A (Standard Bridge)"}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-apple-muted uppercase tracking-wider mb-2 flex items-center gap-1.5 font-sans">
                  <Cpu size={12} className="text-apple-purple" /> Silicon &amp; Processor Architecture
                </div>
                <div className="bg-apple-card p-3 rounded-xl border border-apple-border space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-apple-muted">Target Profile</span>
                    <span className={target ? "text-apple-text font-semibold" : "text-apple-amber font-semibold"}>
                      {target?.name || "Not Selected"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-apple-muted">CPU Architecture</span>
                    <span className="text-apple-text">
                      {target?.architecture || "Select Target Silicon in sidebar"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-apple-muted">Vendor Silicon Family</span>
                    <span className="text-apple-text">
                      {target?.vendor || "Not Selected"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-apple-muted">Default Boot Baud</span>
                    <span className="text-apple-green font-semibold">
                      {target ? `${target.defaultBaudRate} bps` : "Not Selected"}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-apple-muted uppercase tracking-wider mb-2 flex items-center gap-1.5 font-sans">
                  <ShieldCheck size={12} className="text-apple-green" /> Hardware Constraints Matrix
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-apple-card p-2.5 rounded-xl border border-apple-border text-center">
                    <span className="text-[10px] text-apple-muted block">Total GPIOs</span>
                    <span className="text-base font-bold text-apple-text">
                      {target?.pins.length || 0}
                    </span>
                  </div>
                  <div className="bg-apple-card p-2.5 rounded-xl border border-apple-border text-center">
                    <span className="text-[10px] text-apple-muted block">Strapping Pins</span>
                    <span className="text-base font-bold text-apple-amber">
                      {target?.pins.filter((p) => p.isStrappingPin).length || 0}
                    </span>
                  </div>
                  <div className="bg-apple-card p-2.5 rounded-xl border border-apple-border text-center">
                    <span className="text-[10px] text-apple-muted block">Input-Only Pins</span>
                    <span className="text-base font-bold text-apple-red">
                      {target?.pins.filter((p) => p.isInputOnly).length || 0}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-apple-amber/10 border border-apple-amber/25 rounded-xl p-3 flex items-start gap-2 text-apple-amber">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <div className="text-[11px] font-sans leading-relaxed">
                  <span className="font-semibold block">Silicon Errata &amp; Safe Flashing Advisory:</span>
                  {(() => {
                    const strapPins = target?.pins.filter((p) => p.isStrappingPin) ?? [];
                    const strapLabel =
                      strapPins.length > 0
                        ? strapPins.map((p) => p.name).join(", ")
                        : "GPIO 0, 2, 12, 15";
                    return (
                      <>
                        Strapping pins <span className="font-mono font-bold">{strapLabel}</span>{" "}
                        control internal boot modes on {target?.name || "this microcontroller"}.
                        Leave strapping pins undisturbed during power-on reset and flashing.
                      </>
                    );
                  })()}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="studio-modal-footer">
          <span className="text-[10px] text-apple-muted font-mono">
            {device ? `Status: ACTIVE ON ${device.portName}` : "Status: LISTENING ON USB"}
          </span>
          <button type="button" onClick={onClose} className="studio-btn-secondary">
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
