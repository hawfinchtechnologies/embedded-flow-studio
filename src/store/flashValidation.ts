import type { DiscoveredDevice, TargetDefinition } from "../types/device";

export const TARGET_NOT_SELECTED_ERROR =
  "Target Silicon not selected. Please select a Target Silicon board profile in the left sidebar before flashing.";

export const KNOWN_TARGET_IDS = [
  "esp32",
  "esp32s3",
  "esp32c3",
  "esp32c6",
  "esp8266",
  "rp2040",
  "stm32f401",
] as const;

export type TargetSelectionValidation =
  | { ok: true }
  | { ok: false; message: string };

/**
 * Validates that the user has explicitly chosen a valid Target Silicon board profile
 * before allowing firmware flashing to begin.
 */
export function validateFlashTargetSelection(
  selectedTargetId: string,
  targets: TargetDefinition[]
): TargetSelectionValidation {
  const trimmed = selectedTargetId.trim();
  if (!trimmed) {
    return { ok: false, message: TARGET_NOT_SELECTED_ERROR };
  }

  if (selectedTargetId !== trimmed) {
    return {
      ok: false,
      message: `Selected Target Silicon '${selectedTargetId}' is not a valid board profile. Please select a supported board before flashing.`,
    };
  }

  const isKnown =
    targets.length > 0
      ? targets.some((t) => t.id === selectedTargetId)
      : (KNOWN_TARGET_IDS as readonly string[]).includes(selectedTargetId);

  if (!isKnown) {
    return {
      ok: false,
      message: `Selected Target Silicon '${selectedTargetId}' is not a valid board profile. Please select a supported board before flashing.`,
    };
  }

  return { ok: true };
}

function normalizeHexId(val?: string): string {
  return (val ?? "").trim().toLowerCase().replace(/^0x/, "");
}

/**
 * Detects unambiguous USB VID/PID hardware mismatches between the connected board and
 * the selected Target Silicon profile. Intentionally ignores shared USB-UART bridges
 * (CP2102 10c4:ea60, CH340 1a86:7523, FT232R 0403:6001) to avoid false positives.
 */
export function detectDeviceTargetMismatch(
  device: DiscoveredDevice | null,
  selectedTargetId: string
): string | null {
  if (!device || !selectedTargetId.trim()) return null;

  const vid = normalizeHexId(device.vid);
  const pid = normalizeHexId(device.pid);
  if (!vid) return null;

  if (vid === "2e8a" && selectedTargetId !== "rp2040") {
    return `Connected USB device (${device.detectedChip} on ${device.portName}, VID:PID ${vid}:${pid || "----"}) identifies as Raspberry Pi RP2040, but Target Silicon is set to '${selectedTargetId}'. Continue flashing anyway?`;
  }

  if (vid === "0483" && (pid === "3748" || pid === "374b") && selectedTargetId !== "stm32f401") {
    return `Connected USB device (${device.detectedChip} on ${device.portName}, VID:PID ${vid}:${pid}) identifies as an ST-LINK STM32 programmer, but Target Silicon is set to '${selectedTargetId}'. Continue flashing anyway?`;
  }

  if (
    vid === "303a" &&
    pid === "1001" &&
    !["esp32s3", "esp32c3", "esp32c6"].includes(selectedTargetId)
  ) {
    return `Connected USB device (${device.detectedChip} on ${device.portName}, VID:PID ${vid}:${pid}) uses Espressif Native USB Serial/JTAG (ESP32-S3/C3/C6), but Target Silicon is set to '${selectedTargetId}'. Continue flashing anyway?`;
  }

  return null;
}
