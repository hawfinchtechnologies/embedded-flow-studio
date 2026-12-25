import { create } from "zustand";
import { isTauriEnvironment } from "../services/tauri";
import {
  checkForAppUpdate,
  clearActiveUpdate,
  downloadAndInstallActiveUpdate,
  relaunchApplication,
  sanitizeUpdaterError,
  type DownloadProgress,
  type UpdaterInfo,
} from "../services/updaterService";

export type UpdaterStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "downloading"
  | "installing"
  | "ready-to-restart"
  | "error"
  | "unsupported";

export type UpdaterErrorSource = "check" | "install" | "restart";

export interface CheckForUpdatesOptions {
  silent?: boolean;
}

interface UpdaterState {
  status: UpdaterStatus;
  isModalOpen: boolean;
  updateInfo: UpdaterInfo | null;
  progress: DownloadProgress | null;
  error: string | null;
  errorSource: UpdaterErrorSource | null;
  lastCheckedAt: string | null;
  hasCheckedOnStartup: boolean;

  checkForUpdates: (options?: CheckForUpdatesOptions) => Promise<void>;
  downloadAndInstall: () => Promise<void>;
  restartApp: () => Promise<void>;
  openModal: () => void;
  closeModal: () => void;
  resetError: () => void;
  resetStore: () => Promise<void>;
}

const INITIAL_STATE = {
  status: "idle" as UpdaterStatus,
  isModalOpen: false,
  updateInfo: null as UpdaterInfo | null,
  progress: null as DownloadProgress | null,
  error: null as string | null,
  errorSource: null as UpdaterErrorSource | null,
  lastCheckedAt: null as string | null,
  hasCheckedOnStartup: false,
};

export const useUpdaterStore = create<UpdaterState>((set, get) => ({
  ...INITIAL_STATE,

  openModal: () => set({ isModalOpen: true }),

  closeModal: () => {
    if (get().status === "installing") return;
    set({ isModalOpen: false });
  },

  resetError: () => {
    const { updateInfo, errorSource } = get();
    const nextStatus: UpdaterStatus =
      errorSource === "restart"
        ? "ready-to-restart"
        : updateInfo
          ? "available"
          : "idle";
    set({ error: null, errorSource: null, status: nextStatus });
  },

  resetStore: async () => {
    await clearActiveUpdate();
    set({ ...INITIAL_STATE });
  },

  checkForUpdates: async (options = {}) => {
    const silent = Boolean(options.silent);
    const currentStatus = get().status;
    if (
      currentStatus === "checking" ||
      currentStatus === "downloading" ||
      currentStatus === "installing"
    ) {
      if (!silent) {
        set({ isModalOpen: true });
      }
      return;
    }

    if (silent && !isTauriEnvironment()) {
      set({ hasCheckedOnStartup: true });
      return;
    }

    set({
      status: "checking",
      error: null,
      errorSource: null,
      progress: null,
      isModalOpen: silent ? get().isModalOpen : true,
      hasCheckedOnStartup: silent ? true : get().hasCheckedOnStartup,
    });

    try {
      const result = await checkForAppUpdate();
      const checkedAt = new Date().toISOString();

      if (!result.supported) {
        set({
          status: "unsupported",
          updateInfo: null,
          lastCheckedAt: checkedAt,
          error: null,
        });
        return;
      }

      if (result.available && result.update) {
        set({
          status: "available",
          updateInfo: result.update,
          lastCheckedAt: checkedAt,
          error: null,
        });
        return;
      }

      set({
        status: "up-to-date",
        updateInfo: null,
        lastCheckedAt: checkedAt,
        error: null,
      });
    } catch (err) {
      if (silent) {
        set({
          status: "idle",
          error: null,
          errorSource: null,
        });
        return;
      }
      set({
        status: "error",
        error: sanitizeUpdaterError(err),
        errorSource: "check",
      });
    }
  },

  downloadAndInstall: async () => {
    const currentStatus = get().status;
    if (currentStatus === "downloading" || currentStatus === "installing") return;

    set({
      status: "downloading",
      error: null,
      errorSource: null,
      isModalOpen: true,
      progress: { downloadedBytes: 0, totalBytes: null, percentage: null },
    });

    try {
      await downloadAndInstallActiveUpdate(
        (progress) => set({ progress }),
        () => set({ status: "installing" }),
      );
      set((state) => ({
        status: "ready-to-restart",
        error: null,
        errorSource: null,
        progress: {
          downloadedBytes: state.progress?.totalBytes ?? state.progress?.downloadedBytes ?? 0,
          totalBytes: state.progress?.totalBytes ?? null,
          percentage: 100,
        },
      }));
    } catch (err) {
      set({
        status: "error",
        error: sanitizeUpdaterError(err),
        errorSource: "install",
      });
    }
  },

  restartApp: async () => {
    try {
      await relaunchApplication();
    } catch (err) {
      set({
        status: "error",
        error: sanitizeUpdaterError(err),
        errorSource: "restart",
      });
    }
  },
}));
