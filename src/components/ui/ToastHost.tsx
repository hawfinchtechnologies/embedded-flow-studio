import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useDialogStore, type ToastTone } from "../../store/useDialogStore";

const TONE_STYLES: Record<ToastTone, { border: string; icon: React.ReactNode }> = {
  success: {
    border: "border-apple-green/35 bg-apple-surface",
    icon: <CheckCircle2 size={14} className="text-apple-green shrink-0" />,
  },
  error: {
    border: "border-apple-red/35 bg-apple-surface",
    icon: <AlertCircle size={14} className="text-apple-red shrink-0" />,
  },
  warning: {
    border: "border-apple-amber/35 bg-apple-surface",
    icon: <AlertTriangle size={14} className="text-apple-amber shrink-0" />,
  },
  info: {
    border: "border-apple-blue/35 bg-apple-surface",
    icon: <Info size={14} className="text-apple-blue shrink-0" />,
  },
};

export const ToastHost: React.FC = () => {
  const toasts = useDialogStore((s) => s.toasts);
  const dismissToast = useDialogStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-10 right-4 z-[95] flex flex-col gap-2 max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = TONE_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-apple text-xs text-apple-text ${style.border}`}
          >
            {style.icon}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 rounded text-apple-muted hover:text-apple-text transition-colors shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
