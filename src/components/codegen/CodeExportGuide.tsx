import React from "react";
import { ExternalLink, ShieldCheck, Terminal } from "lucide-react";
import type { TargetProfile } from "../../services/codegen";

interface CodeExportGuideProps {
  boardName: string;
  portPath?: string;
  profile: TargetProfile;
}

export const CodeExportGuide: React.FC<CodeExportGuideProps> = ({
  boardName,
  portPath,
  profile,
}) => {
  return (
    <div className="flex-1 overflow-y-auto space-y-4 pr-1">
      <div className="bg-apple-surface p-4 rounded-xl border border-apple-border space-y-3">
        <div className="flex items-center gap-2 text-apple-text font-semibold text-xs">
          <Terminal size={14} className="text-apple-purple" />
          Hardware Verification Instructions
        </div>
        <div className="text-[11px] text-apple-muted leading-relaxed space-y-2">
          <p>
            Follow these steps to compile and flash this sketch to your board on port{" "}
            <code className="bg-apple-card px-1 py-0.5 rounded text-apple-text border border-apple-border">
              {portPath || "detected port"}
            </code>
            :
          </p>
          <ol className="list-decimal list-inside space-y-1.5 pl-1 text-apple-text">
            <li>
              Click <strong>Download .zip</strong> to save the ready-to-open sketch folder, or switch to{" "}
              <strong>Single File</strong> to copy one combined sketch.
            </li>
            <li>
              Extract the folder and open <code>embedded_flow_studio.ino</code> in <strong>Arduino IDE</strong>.
            </li>
            <li>
              Ensure required libraries such as <code>PubSubClient</code> are installed in Library Manager.
            </li>
            <li>
              Board Setup: <strong>{boardName}</strong> — {profile.boardGuide}
            </li>
            {profile.hasUsbNative && (
              <li>
                Native USB Serial: Enable <strong>USB CDC On Boot</strong> so <code>Serial</code> output appears on the native USB port.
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
              Select your detected USB serial port, click <strong>Upload</strong>, and open Serial Monitor at{" "}
              <strong>115200 baud</strong>.
            </li>
          </ol>
        </div>
      </div>

      <div className="bg-apple-surface p-4 rounded-xl border border-apple-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-apple-text font-semibold text-xs">Inspect Live MQTT Telemetry</span>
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
        <p className="text-[11px] text-apple-muted leading-relaxed">
          Network passwords and topics are compiled into masked byte arrays inside{" "}
          <code>secrets.h</code> (or in the single sketch file) rather than plaintext string literals.
          For physical flash-dump protection, enable hardware flash encryption on supported devices.
        </p>
      </div>
    </div>
  );
};
