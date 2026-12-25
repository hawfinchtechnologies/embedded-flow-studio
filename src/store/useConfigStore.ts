import { create } from "zustand";
import type { AppConfig } from "../types/settings";
import { TauriApi } from "../services/tauri";

type ThemeMode = "dark" | "light";

interface ConfigState {
  config: AppConfig | null;
  theme: ThemeMode;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  loadConfig: () => Promise<void>;
  saveConfig: (newConfig: AppConfig) => Promise<void>;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

const getInitialTheme = (): ThemeMode => {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem("embedded_flow_studio_theme") as ThemeMode | null;
    if (saved === "light" || saved === "dark") {
      applyThemeClass(saved);
      return saved;
    }
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
      applyThemeClass("light");
      return "light";
    }
  }
  applyThemeClass("dark");
  return "dark";
};

const applyThemeClass = (theme: ThemeMode) => {
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.setAttribute("data-theme", theme);
    root.style.colorScheme = theme;
    if (document.body) {
      document.body.classList.remove("light", "dark");
      document.body.classList.add(theme);
      document.body.style.colorScheme = theme;
    }
  }
};

const initialTheme = getInitialTheme();

export const useConfigStore = create<ConfigState>((set, get) => ({
  config: null,
  theme: initialTheme,
  isLoading: false,
  isSaving: false,
  error: null,

  setTheme: (theme: ThemeMode) => {
    applyThemeClass(theme);
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("embedded_flow_studio_theme", theme);
    }
    set({ theme });
    const current = get().config;
    if (current && current.system.theme !== theme) {
      const updated: AppConfig = {
        ...current,
        system: { ...current.system, theme },
      };
      get().saveConfig(updated);
    }
  },

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },

  loadConfig: async () => {
    set({ isLoading: true, error: null });
    try {
      const config = await TauriApi.getConfig();
      const localSaved = typeof localStorage !== "undefined" ? localStorage.getItem("embedded_flow_studio_theme") : null;
      const themeFromConfig = (config?.system?.theme === "light" || config?.system?.theme === "dark") ? (config.system.theme as ThemeMode) : null;
      const activeTheme: ThemeMode = themeFromConfig || (localSaved === "light" || localSaved === "dark" ? localSaved : get().theme);
      applyThemeClass(activeTheme);
      set({ config, theme: activeTheme, isLoading: false });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
    }
  },

  saveConfig: async (newConfig: AppConfig) => {
    set({ isSaving: true, error: null });
    try {
      await TauriApi.updateConfig(newConfig);
      if (newConfig.system.theme === "light" || newConfig.system.theme === "dark") {
        applyThemeClass(newConfig.system.theme as ThemeMode);
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("embedded_flow_studio_theme", newConfig.system.theme);
        }
        set({ config: newConfig, theme: newConfig.system.theme as ThemeMode, isSaving: false });
      } else {
        set({ config: newConfig, isSaving: false });
      }
    } catch (err) {
      set({ error: (err as Error).message, isSaving: false });
    }
  },
}));
