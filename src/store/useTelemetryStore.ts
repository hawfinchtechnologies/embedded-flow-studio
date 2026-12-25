import { create } from "zustand";
import { TauriApi } from "../services/tauri";
import { TelemetryJsonParser, type TelemetryPoint } from "../components/dashboard/TelemetryJsonParser";

const PALETTE = [
  "#0A84FF", // Blue
  "#30D158", // Green
  "#FF9F0A", // Orange
  "#BF5AF2", // Purple
  "#64D2FF", // Cyan
  "#FF375F", // Pink
  "#FFD60A", // Yellow
  "#5E5CE6", // Indigo
];

export interface ChannelMeta {
  color: string;
  visible: boolean;
}

interface TelemetryState {
  points: TelemetryPoint[];
  channels: Record<string, ChannelMeta>;
  isPaused: boolean;
  windowSeconds: number;
  sampleCount: number;
  addPoints: (newPoints: TelemetryPoint[]) => void;
  toggleChannel: (key: string) => void;
  setWindowSeconds: (sec: number) => void;
  togglePause: () => void;
  clearData: () => void;
  exportCsv: () => void;
  initTelemetryListener: () => Promise<() => void>;
}

const parser = new TelemetryJsonParser();
const MAX_POINTS = 5000;

export const useTelemetryStore = create<TelemetryState>((set, get) => ({
  points: [],
  channels: {},
  isPaused: false,
  windowSeconds: 60,
  sampleCount: 0,

  addPoints: (newPoints) => {
    if (get().isPaused || newPoints.length === 0) return;
    const { points, channels } = get();
    const updatedChannels = { ...channels };

    for (const pt of newPoints) {
      if (!updatedChannels[pt.key]) {
        const idx = Object.keys(updatedChannels).length % PALETTE.length;
        updatedChannels[pt.key] = { color: PALETTE[idx], visible: true };
      }
    }

    const merged = [...points, ...newPoints];
    const pruned = merged.length > MAX_POINTS ? merged.slice(merged.length - MAX_POINTS) : merged;

    set({
      points: pruned,
      channels: updatedChannels,
      sampleCount: get().sampleCount + newPoints.length,
    });
  },

  toggleChannel: (key) => {
    const { channels } = get();
    if (!channels[key]) return;
    set({
      channels: {
        ...channels,
        [key]: { ...channels[key], visible: !channels[key].visible },
      },
    });
  },

  setWindowSeconds: (sec) => set({ windowSeconds: sec }),

  togglePause: () => set((s) => ({ isPaused: !s.isPaused })),

  clearData: () => {
    parser.reset();
    set({ points: [], sampleCount: 0 });
  },

  exportCsv: () => {
    const { points, channels } = get();
    const keys = Object.keys(channels);
    if (points.length === 0 || keys.length === 0) return;

    // Group by timestamp ms
    const timeMap = new Map<number, Record<string, number>>();
    for (const pt of points) {
      if (!timeMap.has(pt.timestamp)) timeMap.set(pt.timestamp, {});
      timeMap.get(pt.timestamp)![pt.key] = pt.value;
    }

    const header = ["Timestamp_ISO", "Timestamp_Ms", ...keys].join(",");
    const rows: string[] = [header];

    for (const [ts, vals] of timeMap.entries()) {
      const iso = new Date(ts).toISOString();
      const line = [iso, ts, ...keys.map((k) => (vals[k] !== undefined ? vals[k] : ""))].join(",");
      rows.push(line);
    }

    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `telemetry_${new Date().toISOString().replace(/[:.]/g, "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  },

  initTelemetryListener: async () => {
    const unlisten = await TauriApi.onSerialData((chunk) => {
      const parsed = parser.parseChunk(chunk);
      if (parsed.length > 0) {
        get().addPoints(parsed);
      }
    });
    return unlisten;
  },
}));
