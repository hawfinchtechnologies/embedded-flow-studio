import type { TargetDefinition } from "../../../types/device";
import { getTargetProfile, TARGET_PROFILES } from "../../../services/codegen/target_profile";

export interface NodeTargetCompatibility {
  supported: boolean;
  badge?: string;
  reason?: string;
}

/**
 * Resolves whether a palette block is supported on the selected microcontroller target
 * and returns a concise badge + explanatory tooltip reason when constrained or unsupported.
 */
export function getNodeTargetCompatibility(
  nodeType: string,
  targetId: string,
  target?: TargetDefinition
): NodeTargetCompatibility {
  const isKnownEsp = Object.prototype.hasOwnProperty.call(TARGET_PROFILES, targetId);
  if (isKnownEsp) {
    const profile = getTargetProfile(targetId);
    if (profile.isEsp8266 && nodeType === "ble_notify") {
      return {
        supported: false,
        badge: "ESP32 Family Only",
        reason: "ESP8266 hardware does not include a Bluetooth Low Energy (BLE) radio.",
      };
    }
    if (profile.isEsp8266 && nodeType === "rtos_task") {
      return {
        supported: false,
        badge: "ESP32 Family Only",
        reason: "ESP8266 runs single-core NONOS firmware and does not support FreeRTOS task pinning.",
      };
    }
    if (profile.coreCount === 1 && profile.hasRtos && nodeType === "rtos_task") {
      return {
        supported: true,
        badge: "Core 0",
        reason: `${profile.displayName} is single-core; FreeRTOS tasks run on Core 0 only.`,
      };
    }
    return { supported: true };
  }

  if (target) {
    if (nodeType === "ble_notify" && !target.supportedCapabilities.includes("bluetooth_ble")) {
      return {
        supported: false,
        badge: "BLE Only",
        reason: `${target.name} does not support Bluetooth Low Energy (BLE).`,
      };
    }
    if (
      ["wifi", "mqtt_pub", "mqtt_sub", "mqtt_tls", "web_server", "esp_now", "ota_update", "modbus_tcp"].includes(
        nodeType
      ) &&
      !target.supportedCapabilities.includes("wifi")
    ) {
      return {
        supported: false,
        badge: "Wi-Fi Only",
        reason: `${target.name} does not include onboard Wi-Fi networking.`,
      };
    }
  }

  return { supported: true };
}
