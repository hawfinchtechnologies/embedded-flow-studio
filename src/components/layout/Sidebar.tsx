import React, { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Cpu, Layers, Search, X, Check, AlertTriangle } from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";
import {
  CATEGORIES_META,
  ALL_NODE_PRESETS,
  type AccordionCategoryId,
  type NodePreset,
} from "./sidebar/sidebarPresets";
import { AccordionSection } from "./sidebar/AccordionSection";
import { getNodeTargetCompatibility } from "./sidebar/nodeTargetSupport";

export const Sidebar: React.FC = () => {
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targetHighlightNonce = useFlowStore((s) => s.targetHighlightNonce);
  const setSelectedTargetId = useFlowStore((s) => s.setSelectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const capabilities = useFlowStore((s) => s.capabilities);
  const addNode = useFlowStore((s) => s.addNode);
  const targetSelectRef = useRef<HTMLSelectElement | null>(null);

  useEffect(() => {
    if (targetHighlightNonce > 0 && targetSelectRef.current) {
      targetSelectRef.current.focus();
      targetSelectRef.current.scrollIntoView?.({ block: "nearest" });
    }
  }, [targetHighlightNonce]);

  const [searchQuery, setSearchQuery] = useState("");
  const [openSections, setOpenSections] = useState<Record<AccordionCategoryId, boolean>>({
    io: true,
    cloud: true,
    logic: true,
    power: true,
  });
  const [hoveredNode, setHoveredNode] = useState<NodePreset | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const isSearching = searchQuery.trim().length > 0;
  const q = searchQuery.toLowerCase().trim();

  const filteredPresets = useMemo(() => {
    if (!isSearching) return ALL_NODE_PRESETS;
    return ALL_NODE_PRESETS.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.desc.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q)
    );
  }, [isSearching, q]);

  const toggleSection = (catId: AccordionCategoryId) => {
    setOpenSections((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleHoverNode = (preset: NodePreset | null, e?: React.MouseEvent<HTMLButtonElement>) => {
    if (!preset || !e) {
      setHoveredNode(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({ top: rect.top + rect.height / 2, left: rect.right + 10 });
    setHoveredNode(preset);
  };

  return (
    <aside className="w-64 border-r border-apple-border bg-apple-surface flex flex-col h-full select-none z-20 shrink-0">
      {/* Target Controller Selection */}
      <div className="p-3 border-b border-apple-border space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-apple-muted tracking-wider uppercase">
          <span className="flex items-center gap-1.5">
            <Cpu size={12} className="text-apple-blue" /> Target Silicon
          </span>
          <span className="text-[10px] text-apple-blue font-mono normal-case">
            {targets.length > 0 ? `${targets.length} Profiles` : "0 Profiles"}
          </span>
        </div>

        <select
          id="target-silicon-select"
          ref={targetSelectRef}
          value={selectedTargetId}
          onChange={(e) => setSelectedTargetId(e.target.value)}
          disabled={targets.length === 0}
          aria-label="Target Silicon Profile"
          className={`studio-select w-full font-medium transition-all ${
            !selectedTargetId
              ? targetHighlightNonce > 0
                ? "border-apple-amber ring-2 ring-apple-amber/60"
                : "border-apple-amber/70"
              : ""
          }`}
        >
          <option value="" disabled className="bg-apple-surface text-apple-muted">
            {targets.length === 0 ? "Loading Target Silicon..." : "Select Target Silicon..."}
          </option>
          {targets.map((t) => (
            <option key={t.id} value={t.id} className="bg-apple-surface text-apple-text">
              {t.name} ({t.family})
            </option>
          ))}
        </select>

        {currentTarget ? (
          <div className="text-[10px] text-apple-muted leading-tight font-mono bg-apple-card px-2.5 py-1.5 rounded-lg border border-apple-border flex items-center justify-between gap-2">
            <span className="truncate">
              <span className="text-apple-text font-semibold">{currentTarget.architecture}</span> • {currentTarget.vendor}
            </span>
            <span className="text-apple-blue shrink-0">{currentTarget.pins.length} GPIOs</span>
          </div>
        ) : (
          <div className="text-[10px] text-apple-amber leading-tight bg-apple-amber/10 px-2.5 py-1.5 rounded-lg border border-apple-amber/40 flex items-center gap-1.5">
            <AlertTriangle size={11} className="shrink-0" />
            <span>Select Target Silicon before flashing</span>
          </div>
        )}
      </div>

      {/* Real-time Search Input */}
      <div className="p-2.5 border-b border-apple-border">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-apple-muted pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search nodes (mqtt, pwm, json)..."
            spellCheck={false}
            className="studio-input w-full pl-8 pr-7"
          />
          {isSearching && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-apple-muted hover:text-apple-text p-0.5"
              title="Clear search"
              aria-label="Clear search"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Accordion Node Library */}
      <div
        className="flex-1 overflow-y-auto divide-y divide-apple-borderSubtle"
        onScroll={() => setHoveredNode(null)}
      >
        {CATEGORIES_META.map((cat) => {
          const categoryPresets = filteredPresets.filter((p) => p.category === cat.id);
          const totalCategoryCount = ALL_NODE_PRESETS.filter((p) => p.category === cat.id).length;
          const isOpen = isSearching ? categoryPresets.length > 0 : (openSections[cat.id] ?? true);

          return (
            <AccordionSection
              key={cat.id}
              category={cat}
              presets={categoryPresets}
              totalCount={totalCategoryCount}
              isOpen={isOpen}
              isSearching={isSearching}
              targetId={selectedTargetId}
              currentTarget={currentTarget}
              onToggle={() => toggleSection(cat.id)}
              onAddNode={(type) => addNode(type, { x: 260 + Math.random() * 100, y: 140 + Math.random() * 100 })}
              onHoverNode={handleHoverNode}
            />
          );
        })}

        {capabilities.length > 0 && (
          <div className="p-3">
            <div className="text-[10px] font-semibold text-apple-muted uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Layers size={11} /> Hardware Capabilities
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {capabilities.map((cap) => {
                const isSupported = currentTarget?.supportedCapabilities.includes(cap.id);
                return (
                  <div
                    key={cap.id}
                    className={`px-2 py-1 rounded-md border text-[10px] flex items-center justify-between ${
                      isSupported
                        ? "bg-apple-card border-apple-border text-apple-text"
                        : "bg-apple-card/40 border-apple-borderSubtle text-apple-muted opacity-45"
                    }`}
                    title={`${cap.name}: ${cap.description}`}
                  >
                    <span className="truncate">{cap.name}</span>
                    {isSupported && <Check size={10} className="text-apple-green shrink-0 ml-1" />}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Floating Hover Tooltip Portal */}
      {hoveredNode &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed z-[99999] pointer-events-none -translate-y-1/2 w-56 p-3 rounded-xl bg-apple-surface border border-apple-borderStrong shadow-apple text-apple-text"
            style={{
              top: `${Math.max(64, Math.min((typeof window !== "undefined" ? window.innerHeight : 800) - 80, tooltipPos.top))}px`,
              left: `${tooltipPos.left}px`,
            }}
          >
            <div className="flex items-center gap-2 mb-1.5">
              <div className={`p-1.5 rounded-lg border ${hoveredNode.iconBg} ${hoveredNode.color}`}>
                {hoveredNode.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-apple-text truncate">{hoveredNode.label}</div>
                <div className="text-[10px] text-apple-blue font-medium uppercase tracking-wider">
                  {hoveredNode.category}
                </div>
              </div>
            </div>
            <div className="text-[11px] text-apple-muted leading-snug mb-2">
              {hoveredNode.desc}
            </div>
            {(() => {
              const compat = getNodeTargetCompatibility(hoveredNode.type, selectedTargetId, currentTarget);
              return (
                <>
                  {compat.reason && (
                    <div
                      className={`text-[10px] leading-snug mb-2 px-2 py-1 rounded border ${
                        compat.supported
                          ? "bg-apple-blue/10 border-apple-blue/30 text-apple-blue"
                          : "bg-apple-amber/15 border-apple-amber/40 text-apple-amber"
                      }`}
                    >
                      {compat.reason}
                    </div>
                  )}
                  <div className="text-[10px] text-apple-muted font-mono border-t border-apple-border pt-1.5 flex items-center justify-between">
                    <span>Click or drag to canvas</span>
                    <span className={compat.supported ? "text-apple-blue font-semibold" : "text-apple-amber font-semibold"}>
                      {compat.badge ?? "Ready"}
                    </span>
                  </div>
                </>
              );
            })()}
          </div>,
          document.body
        )}
    </aside>
  );
};
