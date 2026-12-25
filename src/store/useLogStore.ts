import { create } from "zustand";
import type { LogEntry, LogFilterLevel } from "../types/logs";
import { TauriApi } from "../services/tauri";

const MAX_LOG_BUFFER = 500;

interface LogState {
  logs: LogEntry[];
  filterLevel: LogFilterLevel;
  searchQuery: string;
  autoScroll: boolean;
  addLog: (entry: LogEntry) => void;
  setFilterLevel: (level: LogFilterLevel) => void;
  setSearchQuery: (query: string) => void;
  setAutoScroll: (enabled: boolean) => void;
  clearLogs: () => void;
  loadHistoricalLogs: () => Promise<void>;
}

export const useLogStore = create<LogState>((set) => ({
  logs: [],
  filterLevel: "ALL",
  searchQuery: "",
  autoScroll: true,

  addLog: (entry) => {
    set((state) => {
      const updated = [...state.logs, entry];
      if (updated.length > MAX_LOG_BUFFER) {
        return { logs: updated.slice(updated.length - MAX_LOG_BUFFER) };
      }
      return { logs: updated };
    });
  },

  setFilterLevel: (filterLevel) => set({ filterLevel }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setAutoScroll: (autoScroll) => set({ autoScroll }),
  clearLogs: () => set({ logs: [] }),

  loadHistoricalLogs: async () => {
    try {
      const historical = await TauriApi.getRecentLogs(100);
      set({ logs: historical });
    } catch {
      // Historical logs non-fatal
    }
  },
}));
