import React, { useState, useMemo, useEffect } from "react";
import { X, Search, LayoutTemplate, Share2, Cpu, Tag, ArrowUpRight } from "lucide-react";
import { useFlowStore } from "../../store/useFlowStore";
import { useDialogStore } from "../../store/useDialogStore";
import { toFlowGraph } from "../../store/flowStoreActions";
import { CURATED_TEMPLATES, type TemplateDefinition } from "./templateData";
import { downloadSanitizedTemplate } from "./templateSanitizer";

interface TemplateBrowserModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES = ["All", "Industrial", "Agriculture", "Long-Range Mesh", "Healthcare"] as const;

export const TemplateBrowserModal: React.FC<TemplateBrowserModalProps> = ({ isOpen, onClose }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedTarget, setSelectedTarget] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");

  const { nodes, edges, selectedTargetId } = useFlowStore();
  const confirmDialog = useDialogStore((s) => s.confirmDialog);
  const promptDialog = useDialogStore((s) => s.promptDialog);
  const showToast = useDialogStore((s) => s.showToast);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const filteredTemplates = useMemo(() => {
    return CURATED_TEMPLATES.filter((tpl) => {
      const matchCat = selectedCategory === "All" || tpl.category === selectedCategory;
      const matchTgt =
        selectedTarget === "All" || tpl.targetId.toLowerCase() === selectedTarget.toLowerCase();
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        tpl.title.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q));
      return matchCat && matchTgt && matchSearch;
    });
  }, [selectedCategory, selectedTarget, searchQuery]);

  const handleLoadTemplate = async (tpl: TemplateDefinition) => {
    if (nodes.length > 0) {
      const ok = await confirmDialog({
        title: "Load Hardware Template",
        message: `Load "${tpl.title}"? Your current canvas nodes will be replaced.`,
        confirmLabel: "Load Template",
      });
      if (!ok) return;
    }

    useFlowStore.setState({
      nodes: tpl.graph.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position || { x: 100, y: 100 },
        data: n.data,
      })),
      edges: tpl.graph.edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        animated: e.animated ?? true,
      })),
      selectedTargetId: tpl.targetId,
    });

    void useFlowStore.getState().validateCurrentFlow();
    showToast(`Loaded template "${tpl.title}".`, "success");
    onClose();
  };

  const handleShareCurrentFlow = async () => {
    const currentGraph = toFlowGraph(nodes, edges, selectedTargetId);
    const title = await promptDialog({
      title: "Export Sanitized Template",
      message: "Name your exported template (credentials will be automatically scrubbed):",
      defaultValue: "My Shared Flow",
      placeholder: "Template name",
      confirmLabel: "Export",
    });
    if (!title) return;
    const res = downloadSanitizedTemplate(currentGraph, title);
    showToast(`Exported template! Sanitized ${res.credentialsRemoved} credential field(s).`, "success");
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Curated Hardware Template Library"
      className="studio-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="studio-modal-panel w-full max-w-5xl h-[620px]">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-apple-blue/15 border border-apple-blue/30 text-apple-blue">
              <LayoutTemplate size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-apple-text">
                Curated Hardware Template Library
              </h2>
              <p className="text-[11px] text-apple-muted">
                Production-grade, verified visual flows for industrial IoT &amp; embedded systems
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShareCurrentFlow()}
              className="studio-btn-secondary"
              title="Strip passwords & export current flow as template"
            >
              <Share2 size={13} className="text-apple-blue" />
              <span>Share Current Flow</span>
            </button>
            <button type="button" onClick={onClose} aria-label="Close templates modal" className="studio-icon-btn">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="px-5 py-2.5 border-b border-apple-border bg-apple-elevated/40 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  selectedCategory === cat
                    ? "bg-apple-blue border-apple-blue text-white"
                    : "bg-apple-card border-apple-border hover:bg-apple-cardHover text-apple-muted hover:text-apple-text"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedTarget}
              onChange={(e) => setSelectedTarget(e.target.value)}
              aria-label="Filter templates by target"
              className="studio-select py-1 font-mono"
            >
              <option value="All">All Silicon Targets</option>
              <option value="esp32">ESP32</option>
              <option value="esp32s3">ESP32-S3</option>
              <option value="esp32c3">ESP32-C3</option>
              <option value="esp32c6">ESP32-C6</option>
              <option value="esp8266">ESP8266</option>
              <option value="rp2040">RP2040</option>
            </select>

            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-apple-muted pointer-events-none" />
              <input
                type="text"
                placeholder="Search templates..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="studio-input w-48 pl-8 py-1"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-4 bg-apple-bg/40">
          {filteredTemplates.length === 0 ? (
            <div className="col-span-2 text-center py-20 text-apple-muted text-xs">
              No templates match your search criteria.
            </div>
          ) : (
            filteredTemplates.map((tpl) => {
              const diffColor =
                tpl.difficulty === "Beginner"
                  ? "text-apple-green bg-apple-green/10 border-apple-green/30"
                  : tpl.difficulty === "Intermediate"
                  ? "text-apple-blue bg-apple-blue/10 border-apple-blue/30"
                  : "text-apple-purple bg-apple-purple/10 border-apple-purple/30";

              return (
                <div
                  key={tpl.id}
                  className="p-4 rounded-xl border border-apple-border bg-apple-surface hover:border-apple-borderStrong transition-colors flex flex-col justify-between group shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${diffColor}`}>
                          {tpl.difficulty}
                        </span>
                        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-apple-card border border-apple-border text-[10px] font-mono text-apple-text uppercase">
                          <Cpu size={10} />
                          {tpl.targetId}
                        </span>
                      </div>
                      <span className="text-[10px] text-apple-muted font-mono">
                        {tpl.graph.nodes.length} nodes · {tpl.graph.edges.length} wires
                      </span>
                    </div>

                    <h3 className="font-semibold text-sm text-apple-text mb-1 group-hover:text-apple-blue transition-colors">
                      {tpl.title}
                    </h3>
                    <p className="text-xs text-apple-muted leading-relaxed mb-3">{tpl.description}</p>

                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {tpl.tags.map((tag) => (
                        <span
                          key={tag}
                          className="flex items-center gap-1 px-2 py-0.5 rounded bg-apple-card text-[10px] text-apple-muted border border-apple-border"
                        >
                          <Tag size={9} />
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-apple-border flex items-center justify-between">
                    <span className="text-[11px] text-apple-muted font-medium">{tpl.category}</span>
                    <button
                      type="button"
                      onClick={() => void handleLoadTemplate(tpl)}
                      className="studio-btn-primary py-1"
                    >
                      <span>Load Template</span>
                      <ArrowUpRight size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
