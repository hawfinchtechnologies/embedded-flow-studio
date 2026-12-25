import React, { useState, useEffect, useRef } from "react";
import {
  Play,
  Square,
  Trash2,
  Copy,
  Check,
  Send,
  ArrowDown,
  Terminal,
} from "lucide-react";
import { TauriApi } from "../../services/tauri";
import { useDeviceStore } from "../../store/useDeviceStore";

const BAUD_RATES = [9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600];

export const SerialMonitor: React.FC = () => {
  const selectedDevice = useDeviceStore((s) => s.selectedDevice);
  const [baudRate, setBaudRate] = useState<number>(115200);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [output, setOutput] = useState<string>("");
  const [inputCommand, setInputCommand] = useState<string>("");
  const [lineEnding, setLineEnding] = useState<string>("CRLF");
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const terminalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    TauriApi.onSerialData((chunk) => {
      setOutput((prev) => {
        const next = prev + chunk;
        return next.length > 50000 ? next.slice(next.length - 40000) : next;
      });
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  useEffect(() => {
    if (autoScroll && terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [output, autoScroll]);

  useEffect(() => {
    return () => {
      if (isConnected) {
        TauriApi.stopSerialMonitor().catch((err) => {
          console.warn("Failed stopping serial monitor on unmount:", err);
        });
      }
    };
  }, [isConnected]);

  const handleToggleConnect = async () => {
    if (isConnected) {
      try {
        await TauriApi.stopSerialMonitor();
      } catch (err) {
        console.warn("Failed stopping serial monitor:", err);
      }
      setIsConnected(false);
      setOutput((prev) => prev + "\n[SYSTEM] Disconnected from serial port.\n");
    } else {
      if (!selectedDevice) {
        setOutput((prev) => prev + "\n[ERROR] No hardware device selected. Plug in your board.\n");
        return;
      }
      try {
        await TauriApi.startSerialMonitor(selectedDevice.path, baudRate);
        setIsConnected(true);
        setOutput((prev) => prev + `\n[SYSTEM] Connected to ${selectedDevice.path} @ ${baudRate} baud.\n`);
      } catch (err) {
        setOutput((prev) => prev + `\n[ERROR] Could not open port: ${String(err)}\n`);
        setIsConnected(false);
      }
    }
  };

  const handleSend = async () => {
    if (!inputCommand || !isConnected) return;

    let payload = inputCommand;
    if (lineEnding === "CRLF") payload += "\r\n";
    else if (lineEnding === "LF") payload += "\n";
    else if (lineEnding === "CR") payload += "\r";

    try {
      await TauriApi.sendSerialData(payload);
      setInputCommand("");
    } catch (err) {
      setOutput((prev) => prev + `\n[ERROR] Failed to send: ${String(err)}\n`);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col h-full bg-apple-surface text-xs font-mono select-text">
      {/* Unified h-9 Serial Toolbar */}
      <div className="h-9 flex items-center justify-between gap-2 px-3 border-b border-apple-border bg-apple-elevated/60 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal size={13} className="text-apple-green shrink-0" />
          <span className="font-semibold text-apple-text text-[11px] font-sans whitespace-nowrap">
            Hardware Serial Monitor
          </span>
          <span className="flex items-center gap-1.5 ml-1 font-mono text-[10px] whitespace-nowrap">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected ? "bg-apple-green animate-pulse" : "bg-apple-muted/45"
              }`}
            />
            <span className="text-apple-muted">
              {selectedDevice ? selectedDevice.portName : "No Device"}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={baudRate}
            disabled={isConnected}
            onChange={(e) => setBaudRate(Number(e.target.value))}
            aria-label="Serial baud rate"
            className="studio-select h-6 py-0 px-2 text-[11px] font-mono"
          >
            {BAUD_RATES.map((rate) => (
              <option key={rate} value={rate} className="bg-apple-surface text-apple-text">
                {rate} baud
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleToggleConnect}
            aria-label={isConnected ? "Disconnect from serial port" : "Connect to serial port"}
            className={`h-6 flex items-center gap-1 px-2.5 rounded-lg text-[11px] font-sans font-semibold transition-colors whitespace-nowrap shrink-0 border ${
              isConnected
                ? "bg-apple-red/15 text-apple-red border-apple-red/35 hover:bg-apple-red/25"
                : "bg-apple-green/15 text-apple-green border-apple-green/35 hover:bg-apple-green/25"
            }`}
          >
            {isConnected ? (
              <>
                <Square size={10} className="fill-current" />
                <span>Disconnect</span>
              </>
            ) : (
              <>
                <Play size={10} className="fill-current" />
                <span>Connect</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setAutoScroll(!autoScroll)}
            aria-label="Toggle auto-scroll"
            className={`h-6 w-6 inline-flex items-center justify-center rounded-md border transition-colors ${
              autoScroll
                ? "bg-apple-blue/15 border-apple-blue/40 text-apple-blue"
                : "bg-apple-card border-apple-border text-apple-muted hover:text-apple-text hover:bg-apple-cardHover"
            }`}
            title="Auto-scroll to bottom"
          >
            <ArrowDown size={12} />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy serial output to clipboard"
            className="h-6 w-6 inline-flex items-center justify-center rounded-md bg-apple-card border border-apple-border text-apple-muted hover:text-apple-text hover:bg-apple-cardHover transition-colors"
            title="Copy all serial output"
          >
            {copied ? <Check size={12} className="text-apple-green" /> : <Copy size={12} />}
          </button>

          <button
            type="button"
            onClick={() => setOutput("")}
            aria-label="Clear serial output buffer"
            className="h-6 w-6 inline-flex items-center justify-center rounded-md bg-apple-card border border-apple-border text-apple-muted hover:text-apple-red hover:border-apple-red/35 transition-colors"
            title="Clear terminal buffer"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {/* Terminal Output Display */}
      <div
        ref={terminalRef}
        className="flex-1 overflow-y-auto p-3 font-mono text-[11px] leading-relaxed text-apple-text whitespace-pre-wrap select-text bg-apple-bg/65"
      >
        {output.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-apple-muted font-sans text-xs gap-1">
            <span className="font-medium text-apple-text/80">Serial monitor idle</span>
            <span className="text-[11px] text-apple-muted">
              {selectedDevice
                ? `Click Connect to open ${selectedDevice.portName} @ ${baudRate} baud`
                : "Connect a microcontroller over USB to begin"}
            </span>
          </div>
        ) : (
          output
        )}
      </div>

      {/* Command Send Bar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-t border-apple-border bg-apple-elevated/40 shrink-0">
        <input
          type="text"
          value={inputCommand}
          disabled={!isConnected}
          onChange={(e) => setInputCommand(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void handleSend()}
          placeholder={
            isConnected
              ? "Send message or AT command to board (press Enter)..."
              : "Connect serial port to send data..."
          }
          className="studio-input flex-1 py-1 font-mono"
        />

        <select
          value={lineEnding}
          disabled={!isConnected}
          onChange={(e) => setLineEnding(e.target.value)}
          aria-label="Serial line ending"
          className="studio-select py-1 text-[11px] font-sans"
        >
          <option value="CRLF">CRLF (\r\n)</option>
          <option value="LF">LF (\n)</option>
          <option value="CR">CR (\r)</option>
          <option value="NONE">No Ending</option>
        </select>

        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={!isConnected || !inputCommand}
          aria-label="Send serial command"
          className="studio-btn-primary py-1"
        >
          <Send size={11} />
          <span>Send</span>
        </button>
      </div>
    </div>
  );
};
