import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Cpu } from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";
import type { FlowNodeData } from "../../types/graph";

const MAX_SUBFLOW_DEPTH = 8;

type PinoutNodeLike = { id: string; data: FlowNodeData };

export const PinoutView: React.FC = () => {
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const nodes = useFlowStore((s) => s.nodes);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);

  const allocatedMap = new Map<number, string[]>();
  const recordPin = (pinNum: number | undefined, roleLabel: string) => {
    if (pinNum === undefined) return;
    const existing = allocatedMap.get(pinNum) ?? [];
    if (!existing.includes(roleLabel)) {
      existing.push(roleLabel);
      allocatedMap.set(pinNum, existing);
    }
  };
  const visitNodes = (list: PinoutNodeLike[], depth: number, prefix?: string) => {
    if (depth > MAX_SUBFLOW_DEPTH) return;
    for (const node of list) {
      const ownLabel = node.data.label || node.data.subflowName || node.id;
      const baseLabel = prefix ? `${prefix} / ${ownLabel}` : ownLabel;
      recordPin(node.data.pin, baseLabel);
      recordPin(node.data.adcPin, baseLabel);
      recordPin(node.data.i2cSda, `${baseLabel} (SDA)`);
      recordPin(node.data.i2cScl, `${baseLabel} (SCL)`);
      recordPin(node.data.rxPin, `${baseLabel} (RX)`);
      recordPin(node.data.txPin, `${baseLabel} (TX)`);
      recordPin(node.data.dePin, `${baseLabel} (DE)`);
      recordPin(node.data.spiCsPin, `${baseLabel} (CS)`);
      recordPin(node.data.spiClkPin, `${baseLabel} (SCK)`);
      recordPin(node.data.spiMisoPin, `${baseLabel} (MISO)`);
      recordPin(node.data.spiMosiPin, `${baseLabel} (MOSI)`);
      recordPin(node.data.resetPin, `${baseLabel} (RST)`);
      recordPin(node.data.irqPin, `${baseLabel} (IRQ)`);
      recordPin(node.data.wakePin, `${baseLabel} (WAKE)`);
      if (
        Array.isArray(node.data.subflowNodes) &&
        node.data.subflowNodes.length > 0 &&
        depth < MAX_SUBFLOW_DEPTH
      ) {
        visitNodes(node.data.subflowNodes, depth + 1, baseLabel);
      }
    }
  };
  visitNodes(nodes, 0);

  return (
    <div className="flex flex-col h-full bg-apple-surface text-xs overflow-hidden">
      {/* Unified h-9 Header Toolbar */}
      <div className="h-9 flex items-center justify-between gap-2 px-3 border-b border-apple-border bg-apple-elevated/60 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu size={13} className="text-apple-blue shrink-0" />
          <span className="font-semibold text-apple-text text-[11px] whitespace-nowrap">
            {currentTarget ? `${currentTarget.name} Pinout` : "Hardware Pinout Inspector"}
          </span>
          {currentTarget && (
            <span className="text-apple-muted text-[11px] font-mono whitespace-nowrap">
              {allocatedMap.size} / {currentTarget.pins.length} GPIOs allocated
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px] shrink-0">
          <span className="flex items-center gap-1 text-apple-green whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-apple-green" /> Allocated
          </span>
          <span className="flex items-center gap-1 text-apple-amber whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-apple-amber" /> Strapping
          </span>
          <span className="flex items-center gap-1 text-apple-red whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-apple-red" /> Input Only
          </span>
        </div>
      </div>

      {/* Pinout Grid */}
      <div className="flex-1 overflow-y-auto p-3 bg-apple-bg/50">
        {!currentTarget ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-apple-muted gap-1">
            <p className="font-medium text-apple-text">No Target Silicon Selected</p>
            <p className="text-[11px]">
              Select a Target Silicon profile in the sidebar to inspect GPIO definitions.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {currentTarget.pins.map((pin) => {
              const allocatedList = allocatedMap.get(pin.number);
              const allocatedTo = allocatedList ? allocatedList.join(", ") : undefined;
              return (
                <div
                  key={pin.number}
                  className={`p-2.5 rounded-lg border transition-colors ${
                    allocatedTo
                      ? "bg-apple-blue/10 border-apple-blue/40"
                      : "bg-apple-surface border-apple-border hover:border-apple-borderStrong"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-apple-text">{pin.name}</span>
                      <span className="text-[10px] text-apple-muted font-mono">#{pin.number}</span>
                    </div>

                    {allocatedTo ? (
                      <span className="flex items-center gap-1 text-[10px] text-apple-blue font-semibold bg-apple-blue/15 px-1.5 py-0.5 rounded">
                        <CheckCircle2 size={10} /> {allocatedTo}
                      </span>
                    ) : (
                      <span className="text-[10px] text-apple-muted font-mono">Free</span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1 mb-1">
                    {pin.isInputOnly && (
                      <span className="flex items-center gap-0.5 text-[9px] font-semibold text-apple-red bg-apple-red/10 border border-apple-red/25 px-1 rounded">
                        <AlertCircle size={9} /> IN-ONLY
                      </span>
                    )}
                    {pin.isStrappingPin && (
                      <span className="flex items-center gap-0.5 text-[9px] font-semibold text-apple-amber bg-apple-amber/10 border border-apple-amber/25 px-1 rounded">
                        <AlertTriangle size={9} /> STRAP
                      </span>
                    )}
                    {pin.capabilities.slice(0, 3).map((cap) => (
                      <span
                        key={cap}
                        className="text-[9px] font-mono text-apple-muted bg-apple-card px-1 rounded border border-apple-border"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>

                  {pin.warning && (
                    <div className="text-[10px] text-apple-amber leading-tight border-t border-apple-borderSubtle pt-1 mt-1">
                      {pin.warning}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
