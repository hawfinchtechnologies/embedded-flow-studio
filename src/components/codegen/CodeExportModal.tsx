import React, { useState, useEffect } from "react";
import { X, Copy, Check, Terminal, ExternalLink, Code, ShieldCheck, ShieldAlert, AlertTriangle } from "lucide-react";
import { getTargetProfile, type GeneratedCode } from "../../services/codegen";
import type { TargetDefinition } from "../../types/device";

interface CodeExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  generatedCode: GeneratedCode | null;
  portPath?: string;
  target?: TargetDefinition | null;
  targetId?: string;
  onToggleObfuscation?: (obfuscate: boolean) => void;
}

export const CodeExportModal: React.FC<CodeExportModalProps> = ({
  isOpen,
  onClose,
  generatedCode,
  portPath,
  target,
  targetId,
  onToggleObfuscation,
}) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"code" | "guide">("code");
  const hasSelectedTarget = Boolean(target || targetId?.trim());
  const effectiveTargetId = target?.id || targetId?.trim() || "esp32";
  const profile = getTargetProfile(effectiveTargetId);
  const boardName = target?.name ?? (hasSelectedTarget ? profile.displayName : "Not Selected (ESP32 preview)");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !generatedCode) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedCode.sourceCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Target Firmware Code"
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-4xl max-h-[85vh] font-sans text-xs">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-apple-blue/15 text-apple-blue border border-apple-blue/30 shrink-0">
              <Code size={15} />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-sm text-apple-text truncate">
                Target Firmware &amp; Execution Code
              </h2>
              <span className="text-[11px] text-apple-muted font-mono">{generatedCode.filename}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleObfuscation && (
              <button
                type="button"
                onClick={() => onToggleObfuscation(!generatedCode.isObfuscated)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  generatedCode.isObfuscated
                    ? "bg-apple-green/10 border-apple-green/35 text-apple-green"
                    : "bg-apple-amber/10 border-apple-amber/35 text-apple-amber"
                }`}
                title="Toggle Compile-Time Credential Masking"
              >
                {generatedCode.isObfuscated ? (
                  <>
                    <ShieldCheck size={13} />
                    <span>Masking: ON</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert size={13} />
                    <span>Plaintext Strings</span>
                  </>
                )}
              </button>
            )}

            <div className="flex items-center bg-apple-bg border border-apple-border rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab("code")}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "code"
                    ? "bg-apple-blue text-white"
                    : "text-apple-muted hover:text-apple-text"
                }`}
              >
                C++ Source
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("guide")}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "guide"
                    ? "bg-apple-blue text-white"
                    : "text-apple-muted hover:text-apple-text"
                }`}
              >
                Flash &amp; Security Guide
              </button>
            </div>

            <button type="button" onClick={onClose} aria-label="Close firmware modal" className="studio-icon-btn">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col p-4 bg-apple-bg/50">
          {activeTab === "code" ? (
            <div className="flex-1 flex flex-col overflow-hidden relative">
              {!hasSelectedTarget && (
                <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-apple-amber/10 border border-apple-amber/40 text-apple-amber text-[11px] flex items-center gap-2">
                  <AlertTriangle size={13} className="shrink-0" />
                  <span>
                    Target Silicon is not selected. Showing ESP32 preview — select a board in the left sidebar before flashing.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between pb-2.5">
                <span className="text-apple-muted text-[11px]">
                  Target Board: <span className="font-mono text-apple-blue">{boardName}</span> | Port:{" "}
                  <span className="font-mono text-apple-green">{portPath || "Not connected"}</span>
                </span>
                <button type="button" onClick={handleCopy} className="studio-btn-primary py-1">
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied ? "Copied!" : "Copy Code"}</span>
                </button>
              </div>

              <div className="flex-1 overflow-auto bg-apple-surface rounded-xl p-3.5 border border-apple-border font-mono text-[11px] text-apple-text leading-relaxed select-text">
                <pre>{generatedCode.sourceCode}</pre>
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              <div className="bg-apple-surface p-4 rounded-xl border border-apple-border space-y-3">
                <div className="flex items-center gap-2 text-apple-text font-semibold text-xs">
                  <Terminal size={14} className="text-apple-purple" />
                  Hardware Verification Instructions
                </div>
                <div className="text-[11px] text-apple-muted leading-relaxed space-y-2">
                  <p>
                    Follow these steps to compile and flash this bare-metal runtime directly to your
                    physical board on port{" "}
                    <code className="bg-apple-card px-1 py-0.5 rounded text-apple-text border border-apple-border">
                      {portPath || "detected port"}
                    </code>
                    :
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 pl-1 text-apple-text">
                    <li>
                      Copy the generated C++ code using the <strong>Copy Code</strong> button.
                    </li>
                    <li>
                      Open <strong>Arduino IDE</strong> or <strong>PlatformIO</strong>.
                    </li>
                    <li>
                      Ensure you have the <code>PubSubClient</code> library installed.
                    </li>
                    <li>
                      Board Setup: <strong>{boardName}</strong> — {profile.boardGuide}
                    </li>
                    {profile.hasUsbNative && (
                      <li>
                        Native USB Serial: Enable <strong>USB CDC On Boot</strong> so{" "}
                        <code>Serial</code> output appears on the native USB port.
                      </li>
                    )}
                    {profile.isEsp8266 && (
                      <li>
                        ESP8266 Board Manager URL:{" "}
                        <code className="bg-apple-card px-1 py-0.5 rounded text-apple-text border border-apple-border break-all">
                          https://arduino.esp8266.com/stable/package_esp8266com_index.json
                        </code>
                      </li>
                    )}
                    <li>
                      Select your detected USB serial port and click <strong>Upload</strong>.
                    </li>
                    <li>
                      Open Serial Monitor at <strong>115200 baud</strong>.
                    </li>
                  </ol>
                </div>
              </div>

              <div className="bg-apple-surface p-4 rounded-xl border border-apple-border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-apple-text font-semibold text-xs">
                    Inspect Live MQTT Telemetry
                  </span>
                  <a
                    href="https://tools.emqx.io"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-apple-blue hover:underline text-[11px]"
                  >
                    Open EMQX Web Client <ExternalLink size={11} />
                  </a>
                </div>
                <p className="text-[11px] text-apple-muted leading-relaxed">
                  Connect to{" "}
                  <code className="bg-apple-card px-1 py-0.5 rounded text-apple-text border border-apple-border">
                    broker.emqx.io
                  </code>{" "}
                  and subscribe to{" "}
                  <code className="bg-apple-card px-1 py-0.5 rounded text-apple-green font-mono border border-apple-border">
                    {`${profile.id}/stats`}
                  </code>{" "}
                  to inspect published telemetry packets.
                </p>
              </div>

              <div className="bg-apple-surface p-4 rounded-xl border border-apple-border space-y-2">
                <div className="flex items-center gap-2 text-apple-green font-semibold text-xs">
                  <ShieldCheck size={14} />
                  Credential Security &amp; Flash Protection
                </div>
                <div className="text-[11px] text-apple-muted leading-relaxed space-y-1.5">
                  <p>
                    <strong className="text-apple-text">1. Compile-Time Masking:</strong> Network
                    passwords and topics are compiled into masked byte arrays rather than plaintext
                    string literals.
                  </p>
                  <p>
                    <strong className="text-apple-text">2. Hardware Flash Encryption:</strong> For
                    physical flash-dump protection, enable hardware flash encryption via eFuse on
                    supported devices.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="studio-modal-footer">
          <span className="text-[10px] text-apple-muted font-mono">
            Status: READY FOR COMPILATION &amp; DEPLOYMENT
          </span>
          <button type="button" onClick={onClose} className="studio-btn-secondary">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
