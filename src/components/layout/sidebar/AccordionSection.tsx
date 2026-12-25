import React from "react";
import { ChevronRight, GripVertical } from "lucide-react";
import type { TargetDefinition } from "../../../types/device";
import type { CategoryMeta, NodePreset } from "./sidebarPresets";
import { getNodeTargetCompatibility } from "./nodeTargetSupport";

interface AccordionSectionProps {
  category: CategoryMeta;
  presets: NodePreset[];
  totalCount: number;
  isOpen: boolean;
  isSearching: boolean;
  targetId?: string;
  currentTarget?: TargetDefinition;
  onToggle: () => void;
  onAddNode: (type: string) => void;
  onHoverNode: (preset: NodePreset | null, e?: React.MouseEvent<HTMLButtonElement>) => void;
}

export const AccordionSection: React.FC<AccordionSectionProps> = ({
  category,
  presets,
  totalCount,
  isOpen,
  isSearching,
  targetId = "esp32",
  currentTarget,
  onToggle,
  onAddNode,
  onHoverNode,
}) => {
  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>, type: string) => {
    e.dataTransfer.setData("application/efs-node-type", type);
    e.dataTransfer.effectAllowed = "copy";
    onHoverNode(null);
  };

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold text-apple-text/85 hover:text-apple-text hover:bg-apple-cardHover transition-colors select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <ChevronRight
            size={12}
            className={`text-apple-muted transition-transform duration-150 shrink-0 ${
              isOpen ? "rotate-90" : ""
            }`}
          />
          <div className="flex items-center gap-1.5 min-w-0">
            {category.icon}
            <span className="tracking-wide truncate">{category.label}</span>
          </div>
        </div>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-apple-card border border-apple-border text-apple-muted shrink-0">
          {isSearching ? `${presets.length}/${totalCount}` : totalCount}
        </span>
      </button>

      {isOpen && (
        <div className="px-2.5 pb-2.5 pt-1">
          {presets.length === 0 ? (
            <div className="text-[10px] text-apple-muted font-mono py-1.5 px-2 italic">
              No matching nodes
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {presets.map((preset) => {
                const compat = getNodeTargetCompatibility(preset.type, targetId, currentTarget);
                return (
                  <button
                    key={preset.type}
                    type="button"
                    draggable
                    onDragStart={(e) => handleDragStart(e, preset.type)}
                    onClick={() => onAddNode(preset.type)}
                    onMouseEnter={(e) => onHoverNode(preset, e)}
                    onMouseLeave={() => onHoverNode(null)}
                    title={compat.reason ?? preset.desc}
                    className={`w-full px-2 py-1.5 rounded-lg border border-apple-border bg-apple-card hover:bg-apple-cardHover hover:border-apple-borderStrong flex items-center gap-2 transition-colors text-left cursor-grab active:cursor-grabbing group ${
                      !compat.supported ? "opacity-55" : ""
                    }`}
                    aria-label={preset.label}
                  >
                    <span
                      className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${preset.iconBg} ${preset.color}`}
                    >
                      {preset.icon}
                    </span>
                    <span className="flex-1 min-w-0 text-[11px] text-apple-text font-medium leading-tight truncate">
                      {preset.label}
                    </span>
                    {compat.badge && (
                      <span
                        className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                          compat.supported
                            ? "bg-apple-blue/10 border-apple-blue/30 text-apple-blue"
                            : "bg-apple-amber/15 border-apple-amber/40 text-apple-amber"
                        }`}
                      >
                        {compat.badge}
                      </span>
                    )}
                    <GripVertical
                      size={12}
                      aria-hidden="true"
                      className="text-apple-muted/60 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
