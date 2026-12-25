import { create } from "zustand";

export type ToastTone = "info" | "success" | "warning" | "error";

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
}

export interface PromptOptions {
  title: string;
  message: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ActiveDialog =
  | {
      kind: "confirm";
      options: ConfirmOptions;
      resolve: (confirmed: boolean) => void;
    }
  | {
      kind: "prompt";
      options: PromptOptions;
      resolve: (value: string | null) => void;
    };

interface DialogState {
  dialog: ActiveDialog | null;
  toasts: ToastItem[];
  confirmDialog: (options: ConfirmOptions) => Promise<boolean>;
  promptDialog: (options: PromptOptions) => Promise<string | null>;
  closeDialog: (result: boolean | string | null) => void;
  showToast: (message: string, tone?: ToastTone, durationMs?: number) => string;
  dismissToast: (id: string) => void;
}

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const useDialogStore = create<DialogState>((set, get) => ({
  dialog: null,
  toasts: [],

  confirmDialog: (options) =>
    new Promise<boolean>((resolve) => {
      const existing = get().dialog;
      if (existing) {
        if (existing.kind === "confirm") existing.resolve(false);
        else existing.resolve(null);
      }
      set({ dialog: { kind: "confirm", options, resolve } });
    }),

  promptDialog: (options) =>
    new Promise<string | null>((resolve) => {
      const existing = get().dialog;
      if (existing) {
        if (existing.kind === "confirm") existing.resolve(false);
        else existing.resolve(null);
      }
      set({ dialog: { kind: "prompt", options, resolve } });
    }),

  closeDialog: (result) => {
    const active = get().dialog;
    if (!active) return;
    set({ dialog: null });
    if (active.kind === "confirm") {
      active.resolve(Boolean(result));
    } else {
      active.resolve(typeof result === "string" ? result : null);
    }
  },

  showToast: (message, tone = "info", durationMs = 3500) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({
      toasts: [...s.toasts.slice(-4), { id, message, tone }],
    }));
    if (durationMs > 0) {
      const timer = setTimeout(() => {
        toastTimers.delete(id);
        get().dismissToast(id);
      }, durationMs);
      toastTimers.set(id, timer);
    }
    return id;
  },

  dismissToast: (id) => {
    const timer = toastTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimers.delete(id);
    }
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));
