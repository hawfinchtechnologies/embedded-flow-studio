import { create } from "zustand";
import type { DiscoveredDevice } from "../types/device";
import { TauriApi } from "../services/tauri";

interface DeviceState {
  devices: DiscoveredDevice[];
  selectedDevice: DiscoveredDevice | null;
  isScanning: boolean;
  lastScanAt: string | null;
  scanDevices: () => Promise<void>;
  selectDevice: (device: DiscoveredDevice | null) => void;
}

export const useDeviceStore = create<DeviceState>((set, get) => ({
  devices: [],
  selectedDevice: null,
  isScanning: false,
  lastScanAt: null,

  scanDevices: async () => {
    set({ isScanning: true });
    try {
      const devices = await TauriApi.scanDevices();
      const currentSelected = get().selectedDevice;

      // Keep selection if device still present, otherwise select first available
      let newSelected = null;
      if (currentSelected && devices.some((d) => d.path === currentSelected.path)) {
        newSelected = currentSelected;
      } else if (devices.length > 0) {
        newSelected = devices[0];
      }

      set({
        devices,
        selectedDevice: newSelected,
        isScanning: false,
        lastScanAt: new Date().toLocaleTimeString(),
      });
    } catch {
      set({ isScanning: false });
    }
  },

  selectDevice: (device) => {
    set({ selectedDevice: device });
  },
}));
