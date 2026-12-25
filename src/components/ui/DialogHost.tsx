import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, HelpCircle, MessageSquare, X } from "lucide-react";
import { useDialogStore } from "../../store/useDialogStore";

export const DialogHost: React.FC = () => {
  const dialog = useDialogStore((s) => s.dialog);
  const closeDialog = useDialogStore((s) => s.closeDialog);
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dialog) return;
    if (dialog.kind === "prompt") {
      setInputValue(dialog.options.defaultValue ?? "");
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    } else {
      requestAnimationFrame(() => {
        confirmBtnRef.current?.focus();
      });
    }
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDialog(dialog.kind === "confirm" ? false : null);
      } else if (e.key === "Enter" && dialog.kind === "confirm") {
        e.preventDefault();
        closeDialog(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, closeDialog]);

  if (!dialog) return null;

  const isDanger = dialog.kind === "confirm" && dialog.options.tone === "danger";

  const handleSubmitPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    closeDialog(trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-dialog-title"
      className="studio-modal-backdrop z-[100]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          closeDialog(dialog.kind === "confirm" ? false : null);
        }
      }}
    >
      <div className="studio-modal-panel w-full max-w-md">
        <div className="studio-modal-header">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-1.5 rounded-lg border shrink-0 ${
                isDanger
                  ? "bg-apple-red/15 border-apple-red/30 text-apple-red"
                  : dialog.kind === "prompt"
                  ? "bg-apple-blue/15 border-apple-blue/30 text-apple-blue"
                  : "bg-apple-amber/15 border-apple-amber/30 text-apple-amber"
              }`}
            >
              {isDanger ? (
                <AlertTriangle size={15} />
              ) : dialog.kind === "prompt" ? (
                <MessageSquare size={15} />
              ) : (
                <HelpCircle size={15} />
              )}
            </div>
            <h2 id="studio-dialog-title" className="text-sm font-semibold text-apple-text truncate">
              {dialog.options.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => closeDialog(dialog.kind === "confirm" ? false : null)}
            aria-label="Close dialog"
            className="studio-icon-btn"
          >
            <X size={14} />
          </button>
        </div>

        {dialog.kind === "prompt" ? (
          <form onSubmit={handleSubmitPrompt}>
            <div className="p-5 space-y-3">
              <p className="text-xs text-apple-muted leading-relaxed">{dialog.options.message}</p>
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={dialog.options.placeholder}
                className="studio-input w-full"
              />
            </div>
            <div className="studio-modal-footer justify-end">
              <button
                type="button"
                onClick={() => closeDialog(null)}
                className="studio-btn-secondary"
              >
                {dialog.options.cancelLabel || "Cancel"}
              </button>
              <button
                type="submit"
                disabled={!inputValue.trim()}
                className="studio-btn-primary"
              >
                {dialog.options.confirmLabel || "Confirm"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="p-5">
              <p className="text-xs text-apple-muted leading-relaxed">{dialog.options.message}</p>
            </div>
            <div className="studio-modal-footer justify-end">
              <button
                type="button"
                onClick={() => closeDialog(false)}
                className="studio-btn-secondary"
              >
                {dialog.options.cancelLabel || "Cancel"}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => closeDialog(true)}
                className={
                  isDanger
                    ? "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-apple-red hover:bg-apple-red/90 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus:outline-none focus:ring-2 focus:ring-apple-red/40"
                    : "studio-btn-primary"
                }
              >
                {dialog.options.confirmLabel || "Confirm"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
