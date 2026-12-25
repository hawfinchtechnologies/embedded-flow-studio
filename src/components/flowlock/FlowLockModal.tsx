import React, { useState, useEffect } from "react";
import { X, Lock, Unlock, ShieldAlert, CheckCircle2 } from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";

interface FlowLockModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AVAILABLE_FIELDS = [
  { key: "ssid", label: "Wi-Fi SSID" },
  { key: "password", label: "Wi-Fi Password" },
  { key: "topic", label: "MQTT Topics" },
  { key: "broker", label: "MQTT Broker Host" },
  { key: "threshold", label: "Setpoint & Thresholds" },
  { key: "intervalMs", label: "Timer Intervals" },
  { key: "pollIntervalMs", label: "Modbus Polling Cadence" },
  { key: "serverIp", label: "Modbus Server IP" },
];

export const FlowLockModal: React.FC<FlowLockModalProps> = ({ isOpen, onClose }) => {
  const { isLocked, lockFlow, unlockFlow, editableFields } = useFlowStore();
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [selectedFields, setSelectedFields] = useState<string[]>(
    editableFields || ["ssid", "password", "topic"]
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (pin.length < 4) {
      setErrorMsg("PIN must be at least 4 characters.");
      return;
    }
    if (pin !== confirmPin) {
      setErrorMsg("PIN confirmation does not match.");
      return;
    }
    setIsSubmitting(true);
    try {
      await lockFlow(pin, selectedFields);
      setPin("");
      setConfirmPin("");
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const ok = await unlockFlow(pin);
      if (ok) {
        setPin("");
        onClose();
      } else {
        setErrorMsg("Incorrect supervisor PIN. Unlock rejected.");
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleField = (key: string) => {
    setSelectedFields((prev) =>
      prev.includes(key) ? prev.filter((f) => f !== key) : [...prev, key]
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isLocked ? "Unlock Flow Canvas" : "Lock Flow"}
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-md">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-1.5 rounded-lg border ${
                isLocked
                  ? "bg-apple-amber/15 border-apple-amber/30 text-apple-amber"
                  : "bg-apple-blue/15 border-apple-blue/30 text-apple-blue"
              }`}
            >
              {isLocked ? <Unlock size={15} /> : <Lock size={15} />}
            </div>
            <h2 className="text-sm font-semibold text-apple-text">
              {isLocked ? "Unlock Flow Canvas" : "Lock Flow (Parameter Mode)"}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close lock dialog" className="studio-icon-btn">
            <X size={15} />
          </button>
        </div>

        <div className="p-5">
          {errorMsg && (
            <div className="mb-4 p-3 bg-apple-red/10 border border-apple-red/30 rounded-lg flex items-center gap-2.5 text-xs text-apple-red">
              <ShieldAlert size={14} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isLocked ? (
            <form onSubmit={(e) => void handleUnlock(e)} className="space-y-4">
              <p className="text-xs text-apple-muted leading-relaxed">
                This flow is currently locked in protected parameter mode. Enter the supervisor PIN
                to unlock visual wiring, node creation, and deletion.
              </p>
              <div>
                <label className="block text-xs font-medium text-apple-text mb-1">
                  Supervisor PIN
                </label>
                <input
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter PIN..."
                  autoFocus
                  className="studio-input w-full py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={onClose} className="studio-btn-secondary">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !pin}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-apple-amber hover:bg-apple-amber/90 disabled:opacity-45 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Unlock size={13} /> Unlock Flow
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={(e) => void handleLock(e)} className="space-y-4">
              <p className="text-xs text-apple-muted leading-relaxed">
                Set a supervisor PIN to freeze the canvas topology. Operators can tune allowed
                operational fields while wiring remains protected.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-apple-text mb-1">New PIN</label>
                  <input
                    type="password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Min 4 digits"
                    className="studio-input w-full py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-apple-text mb-1">
                    Confirm PIN
                  </label>
                  <input
                    type="password"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    placeholder="Repeat PIN"
                    className="studio-input w-full py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-apple-text mb-2">
                  Editable Operational Fields
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-apple-bg p-2.5 rounded-xl border border-apple-border max-h-36 overflow-y-auto">
                  {AVAILABLE_FIELDS.map((f) => {
                    const checked = selectedFields.includes(f.key);
                    return (
                      <button
                        type="button"
                        key={f.key}
                        onClick={() => toggleField(f.key)}
                        className={`flex items-center gap-2 p-1.5 rounded-lg text-left text-xs transition-colors border ${
                          checked
                            ? "bg-apple-blue/15 text-apple-blue border-apple-blue/35 font-medium"
                            : "border-transparent text-apple-muted hover:text-apple-text hover:bg-apple-cardHover"
                        }`}
                      >
                        <CheckCircle2
                          size={13}
                          className={`shrink-0 ${checked ? "text-apple-blue" : "text-apple-muted/50"}`}
                        />
                        <span className="truncate">{f.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={onClose} className="studio-btn-secondary">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !pin || pin !== confirmPin}
                  className="studio-btn-primary"
                >
                  <Lock size={13} /> Lock Flow
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
