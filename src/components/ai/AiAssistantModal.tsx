import React, { useState, useEffect } from "react";
import { X, Sparkles, Cpu, ArrowRight } from "lucide-react";
import { TauriApi } from "../../services/tauri";
import { useFlowStore } from "../../store/useFlowStore";
import type { HardwareAdvice, FlowGraph } from "../../types/graph";
import { getAiSuggestionsForTarget } from "./aiSuggestions";

interface AiAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<"generator" | "advisor">("generator");
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generatedGraph, setGeneratedGraph] = useState<FlowGraph | null>(null);

  const [adviceQuery, setAdviceQuery] = useState("");
  const [advising, setAdvising] = useState(false);
  const [advice, setAdvice] = useState<HardwareAdvice | null>(null);

  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const suggestions = getAiSuggestionsForTarget(selectedTargetId);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const handleGenerate = async (q = prompt) => {
    if (!q.trim()) return;
    setGenerating(true);
    try {
      const graph = await TauriApi.generateFlowFromPrompt(q, selectedTargetId);
      setGeneratedGraph(graph);
    } catch (e) {
      console.error(e);
    } finally {
      setGenerating(false);
    }
  };

  const handleConsult = async (q = adviceQuery) => {
    if (!q.trim()) return;
    setAdvising(true);
    try {
      setAdvice(await TauriApi.explainHardwareConstraint(selectedTargetId, q));
    } catch (e) {
      console.error(e);
    } finally {
      setAdvising(false);
    }
  };

  const handleApply = (replace: boolean) => {
    if (!generatedGraph) return;
    const { nodes: curNodes, edges: curEdges } = useFlowStore.getState();
    const newNodes = generatedGraph.nodes.map((n, i) => ({
      id: replace ? n.id : `${n.id}_${Date.now()}_${i}`,
      type: n.type,
      position: replace
        ? n.position || { x: 100, y: 100 }
        : { x: (n.position?.x || 100) + 120, y: (n.position?.y || 100) + 240 },
      data: n.data,
    }));
    const newEdges = replace
      ? generatedGraph.edges.map((e) => ({ ...e, animated: e.animated ?? true }))
      : curEdges;

    useFlowStore.setState({
      nodes: replace ? newNodes : [...curNodes, ...newNodes],
      edges: newEdges,
      selectedTargetId: replace ? generatedGraph.targetId || selectedTargetId : selectedTargetId,
    });
    void useFlowStore.getState().validateCurrentFlow();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Flow Synthesizer & Hardware Advisor"
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-3xl h-[560px]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-apple-amber/15 border border-apple-amber/30 text-apple-amber">
              <Sparkles size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-apple-text">
                AI Flow Synthesizer &amp; Hardware Advisor
              </h2>
              <p className="text-[11px] text-apple-muted font-mono">
                Target: {selectedTargetId ? selectedTargetId.toUpperCase() : "NO TARGET"} • Heuristic &amp; Hardware Reasoning
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close AI assistant" className="studio-icon-btn">
            <X size={15} />
          </button>
        </div>

        <div className="flex border-b border-apple-border bg-apple-elevated/40 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("generator")}
            className={`flex-1 py-2.5 font-medium transition-colors border-b-2 flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === "generator"
                ? "border-apple-amber text-apple-text bg-apple-card"
                : "border-transparent text-apple-muted hover:text-apple-text"
            }`}
          >
            <Sparkles size={13} className="text-apple-amber" />
            <span>Flow Generator</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("advisor")}
            className={`flex-1 py-2.5 font-medium transition-colors border-b-2 flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === "advisor"
                ? "border-apple-blue text-apple-text bg-apple-card"
                : "border-transparent text-apple-muted hover:text-apple-text"
            }`}
          >
            <Cpu size={13} className="text-apple-blue" />
            <span>Hardware &amp; Pin Advisor</span>
          </button>
        </div>

        {activeTab === "generator" && (
          <div className="flex-1 flex flex-col p-5 overflow-y-auto space-y-4">
            <div>
              <label className="block text-xs font-semibold text-apple-text mb-1.5">
                Describe your intended embedded pipeline in natural language:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Read soil moisture every 10 seconds, filter with EMA, and publish to MQTT"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void handleGenerate()}
                  className="studio-input flex-1 py-2"
                />
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={generating || !prompt.trim()}
                  className="studio-btn-primary px-4 py-2"
                >
                  <Sparkles size={13} />
                  <span>{generating ? "Synthesizing..." : "Generate"}</span>
                </button>
              </div>
            </div>

            <div>
              <span className="text-[11px] text-apple-muted font-semibold uppercase tracking-wider block mb-1.5">
                Quick Examples:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.flow.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => {
                      setPrompt(sug);
                      void handleGenerate(sug);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-apple-card hover:bg-apple-cardHover border border-apple-border text-[11px] text-apple-muted hover:text-apple-text transition-colors text-left"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>

            {generatedGraph && (
              <div className="mt-2 p-4 rounded-xl border border-apple-border bg-apple-card space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-apple-text">Synthesized Flow Graph Preview</span>
                  <span className="text-apple-muted font-mono text-[11px]">
                    {generatedGraph.nodes.length} nodes · {generatedGraph.edges.length} wires
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {generatedGraph.nodes.map((n, i) => (
                    <div
                      key={n.id}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-apple-surface border border-apple-border text-xs"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-apple-amber" />
                      <span className="font-medium text-apple-text">{n.data?.label || n.type}</span>
                      <span className="text-[10px] text-apple-muted font-mono">({n.type})</span>
                      {i < generatedGraph.nodes.length - 1 && (
                        <ArrowRight size={10} className="text-apple-muted ml-1" />
                      )}
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-apple-border flex justify-end gap-2">
                  <button type="button" onClick={() => handleApply(false)} className="studio-btn-secondary">
                    Append to Canvas
                  </button>
                  <button type="button" onClick={() => handleApply(true)} className="studio-btn-primary">
                    Replace Canvas Flow
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "advisor" && (
          <div className="flex-1 flex flex-col p-5 overflow-y-auto space-y-4">
            <div>
              <label className="block text-xs font-semibold text-apple-text mb-1.5">
                Ask about strapping pins, ADC2 conflicts, or hardware peripherals:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Can I use GPIO 12 for relay output?"
                  value={adviceQuery}
                  onChange={(e) => setAdviceQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void handleConsult()}
                  className="studio-input flex-1 py-2"
                />
                <button
                  type="button"
                  onClick={() => void handleConsult()}
                  disabled={advising || !adviceQuery.trim()}
                  className="studio-btn-primary px-4 py-2"
                >
                  <Cpu size={13} />
                  <span>{advising ? "Analyzing..." : "Ask Advisor"}</span>
                </button>
              </div>
            </div>

            <div>
              <span className="text-[11px] text-apple-muted font-semibold uppercase tracking-wider block mb-1.5">
                Common Inquiries:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.advice.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setAdviceQuery(q);
                      void handleConsult(q);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-apple-card hover:bg-apple-cardHover border border-apple-border text-[11px] text-apple-muted hover:text-apple-text transition-colors text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {advice && (
              <div className="p-4 rounded-xl border border-apple-border bg-apple-card space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {advice.severity === "CRITICAL" ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-apple-red/15 border border-apple-red/35 text-apple-red">
                        CRITICAL RISK
                      </span>
                    ) : advice.severity === "WARNING" ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-apple-amber/15 border border-apple-amber/35 text-apple-amber">
                        WARNING
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-apple-blue/15 border border-apple-blue/35 text-apple-blue">
                        INFO
                      </span>
                    )}
                    <h3 className="font-semibold text-xs text-apple-text">{advice.topic}</h3>
                  </div>
                  {advice.pin !== undefined && (
                    <span className="font-mono text-xs text-apple-muted bg-apple-surface border border-apple-border px-2 py-0.5 rounded">
                      Pin {advice.pin}
                    </span>
                  )}
                </div>
                <p className="text-xs text-apple-text/90 leading-relaxed">{advice.explanation}</p>
                <div className="p-2.5 rounded-lg bg-apple-surface border border-apple-border text-xs text-apple-text">
                  <span className="font-semibold text-apple-blue">Recommendation: </span>
                  {advice.recommendation}
                </div>
                {advice.safeAlternatives.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-apple-muted">
                    <span className="text-[11px]">Safe Alternatives:</span>
                    {advice.safeAlternatives.map((p) => (
                      <span
                        key={p}
                        className="px-1.5 py-0.5 rounded bg-apple-green/15 border border-apple-green/35 text-apple-green font-mono text-[10px]"
                      >
                        GPIO {p}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
