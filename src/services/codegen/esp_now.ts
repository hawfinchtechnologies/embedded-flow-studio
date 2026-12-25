import type { FlowGraph, FlowNode } from "../../types/graph";
import { generateEsp8266EspNowSection } from "./esp8266_esp_now";
import { routeDownstreamSignal } from "./signal_router";
import { getTargetProfile, type TargetProfile } from "./target_profile";

export interface EspNowSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export interface EspNowSectionOptions {
  hasWifi?: boolean;
  profile?: TargetProfile;
}

export function sanitizeEspNowId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function parseMacAddress(macStr?: string): { bytesExpr: string; isBroadcast: boolean } {
  const parts = String(macStr ?? "")
    .split(":")
    .map((p) => p.trim());
  if (parts.length === 6 && parts.every((p) => /^[0-9A-Fa-f]{1,2}$/.test(p))) {
    const normalized = parts.map((p) => `0x${p.padStart(2, "0").toUpperCase()}`);
    return {
      bytesExpr: normalized.join(", "),
      isBroadcast: normalized.every((b) => b === "0xFF"),
    };
  }
  return {
    bytesExpr: "0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF",
    isBroadcast: true,
  };
}

export function generateEspNowSection(
  espNowInput?: FlowNode | FlowNode[],
  graph?: FlowGraph,
  options?: EspNowSectionOptions
): EspNowSection {
  const espNowNodes = Array.isArray(espNowInput)
    ? espNowInput
    : espNowInput
      ? [espNowInput]
      : [];

  if (espNowNodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [], loop: [] };
  }

  const profile = options?.profile ?? getTargetProfile(graph?.targetId);
  if (profile.isEsp8266) {
    return generateEsp8266EspNowSection(espNowNodes, graph, options);
  }

  const headers = ["#include <esp_now.h>", "#include <WiFi.h>"];
  if (!options?.hasWifi) {
    headers.push("#include <esp_wifi.h>");
  }

  const globals: string[] = [
    "// --- ESP-NOW Thread-Safe RX Mailbox (Fixed Buffer, Zero VLAs) ---",
    "static portMUX_TYPE espNowMux = portMUX_INITIALIZER_UNLOCKED;",
    'char espNowRxBuf[251] = "";',
    "uint8_t espNowRxMac[6] = {0};",
    "volatile bool espNowRxPending = false;",
  ];

  const functions: string[] = [
    "#if defined(ESP_IDF_VERSION_MAJOR) && (ESP_IDF_VERSION_MAJOR > 5 || (ESP_IDF_VERSION_MAJOR == 5 && ESP_IDF_VERSION_MINOR >= 5))",
    "void onEspNowDataSent(const wifi_tx_info_t *tx_info, esp_now_send_status_t status) {",
    "  const uint8_t *mac_addr = tx_info ? tx_info->des_addr : nullptr;",
    "#else",
    "void onEspNowDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {",
    "#endif",
    "  if (mac_addr) {",
    '    Serial.printf("[ESP-NOW] Packet sent to %02X:%02X:%02X:%02X:%02X:%02X - Status: %s\\n",',
    "      mac_addr[0], mac_addr[1], mac_addr[2], mac_addr[3], mac_addr[4], mac_addr[5],",
    '      status == ESP_NOW_SEND_SUCCESS ? "SUCCESS (ACK)" : "FAIL (NO_ACK)");',
    "  }",
    "}\n",
    "#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3",
    "void onEspNowDataRecv(const esp_now_recv_info_t *recv_info, const uint8_t *data, int len) {",
    "  const uint8_t *src_mac = recv_info ? recv_info->src_addr : nullptr;",
    "#else",
    "void onEspNowDataRecv(const uint8_t *src_mac, const uint8_t *data, int len) {",
    "#endif",
    "  if (!data || len <= 0) return;",
    "  size_t copyLen = (size_t)len;",
    "  if (copyLen >= sizeof(espNowRxBuf)) copyLen = sizeof(espNowRxBuf) - 1;",
    "  portENTER_CRITICAL(&espNowMux);",
    "  memcpy(espNowRxBuf, data, copyLen);",
    "  espNowRxBuf[copyLen] = '\\0';",
    "  if (src_mac) memcpy(espNowRxMac, src_mac, 6);",
    "  else memset(espNowRxMac, 0, 6);",
    "  espNowRxPending = true;",
    "  portEXIT_CRITICAL(&espNowMux);",
    "}\n",
  ];

  const peerMeta = espNowNodes.map((node) => {
    const cleanId = sanitizeEspNowId(node.id);
    const role = node.data.espNowRole ?? "both";
    const parsed = parseMacAddress(node.data.peerMac);
    const rawChannel = Number(node.data.channel ?? 1);
    const channel = Math.max(1, Math.min(13, Number.isFinite(rawChannel) ? Math.round(rawChannel) : 1));
    return { node, cleanId, role, channel, ...parsed };
  });

  peerMeta.forEach((p, idx) => {
    globals.push(
      `// --- ESP-NOW Peer Configuration (${p.cleanId}, Role: ${p.role.toUpperCase()}) ---`,
      `uint8_t PEER_MAC_${p.cleanId}[6] = { ${p.bytesExpr} };`
    );
    if (idx === 0 || (p.role !== "receiver" && !options?.hasWifi)) {
      globals.push(`const int ESPNOW_CHANNEL_${p.cleanId} = ${p.channel};`);
    }

    if (p.role === "receiver") {
      functions.push(
        `bool sendEspNow_${p.cleanId}(const char* payload) {`,
        "  (void)payload;",
        '  Serial.println("[ESP-NOW] Node configured as RECEIVER; TX skipped.");',
        "  return false;",
        "}\n"
      );
    } else {
      functions.push(
        `bool sendEspNow_${p.cleanId}(const char* payload) {`,
        "  if (!payload) return false;",
        "  size_t sendLen = strlen(payload);",
        "  if (sendLen > 250) sendLen = 250;",
        `  esp_err_t res = esp_now_send(PEER_MAC_${p.cleanId}, (const uint8_t*)payload, sendLen);`,
        "  return (res == ESP_OK);",
        "}\n"
      );
    }
  });

  const firstPeer = peerMeta[0];
  const setup: string[] = [
    "  // --- ESP-NOW Setup ---",
    "  WiFi.mode(WIFI_STA);",
  ];
  if (!options?.hasWifi) {
    setup.push(`  esp_wifi_set_channel(ESPNOW_CHANNEL_${firstPeer.cleanId}, WIFI_SECOND_CHAN_NONE);`);
  }
  setup.push(
    "  if (esp_now_init() != ESP_OK) {",
    '    Serial.println("[ESP-NOW] Error initializing ESP-NOW protocol!");',
    "  } else {",
    `    Serial.printf("[ESP-NOW] Initialized on 2.4GHz Channel %d. MAC: %s\\n", ESPNOW_CHANNEL_${firstPeer.cleanId}, WiFi.macAddress().c_str());`,
    "    esp_now_register_send_cb(onEspNowDataSent);",
    "    esp_now_register_recv_cb(onEspNowDataRecv);"
  );

  for (const p of peerMeta) {
    if (p.role === "receiver") continue;
    const peerChannelExpr = options?.hasWifi ? "0" : `ESPNOW_CHANNEL_${p.cleanId}`;
    setup.push(
      `    if (!esp_now_is_peer_exist(PEER_MAC_${p.cleanId})) {`,
      "      esp_now_peer_info_t peerInfo = {};",
      `      memcpy(peerInfo.peer_addr, PEER_MAC_${p.cleanId}, 6);`,
      `      peerInfo.channel = ${peerChannelExpr};`,
      "      peerInfo.encrypt = false;",
      "      if (esp_now_add_peer(&peerInfo) == ESP_OK) {",
      `        Serial.println("[ESP-NOW] Target peer '${p.cleanId}' registered successfully.");`,
      "      }",
      "    }"
    );
  }
  setup.push("  }");

  const loop: string[] = [];
  const rxPeers = peerMeta.filter((p) => p.role !== "sender");
  if (rxPeers.length > 0) {
    loop.push(
      "  // --- ESP-NOW RX Mailbox Dispatch ---",
      "  if (espNowRxPending) {",
      "    char espNowMsg[251];",
      "    uint8_t espNowSenderMac[6];",
      "    portENTER_CRITICAL(&espNowMux);",
      "    memcpy(espNowMsg, espNowRxBuf, sizeof(espNowMsg));",
      "    espNowMsg[sizeof(espNowMsg) - 1] = '\\0';",
      "    memcpy(espNowSenderMac, espNowRxMac, 6);",
      "    espNowRxPending = false;",
      "    portEXIT_CRITICAL(&espNowMux);",
      '    Serial.printf("[ESP-NOW] RX from %02X:%02X:%02X:%02X:%02X:%02X -> %s\\n",',
      "      espNowSenderMac[0], espNowSenderMac[1], espNowSenderMac[2],",
      "      espNowSenderMac[3], espNowSenderMac[4], espNowSenderMac[5], espNowMsg);"
    );

    if (graph) {
      for (const p of rxPeers) {
        if (p.isBroadcast) {
          routeDownstreamSignal(
            graph,
            p.node.id,
            { kind: "string", expr: "espNowMsg", stringExpr: "espNowMsg" },
            "    ",
            loop,
            new Set(),
            "received"
          );
        } else {
          loop.push(`    if (memcmp(espNowSenderMac, PEER_MAC_${p.cleanId}, 6) == 0) {`);
          routeDownstreamSignal(
            graph,
            p.node.id,
            { kind: "string", expr: "espNowMsg", stringExpr: "espNowMsg" },
            "      ",
            loop,
            new Set(),
            "received"
          );
          loop.push("    }");
        }
      }
    }

    loop.push("  }");
  }

  return { headers, globals, setup, functions, loop };
}
