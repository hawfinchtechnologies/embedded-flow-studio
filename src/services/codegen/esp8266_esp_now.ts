import type { FlowGraph, FlowNode } from "../../types/graph";
import type { EspNowSection, EspNowSectionOptions } from "./esp_now";
import { routeDownstreamSignal } from "./signal_router";

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function parseMac(macStr?: string): { bytesExpr: string; isBroadcast: boolean } {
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
  return { bytesExpr: "0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF", isBroadcast: true };
}

export function generateEsp8266EspNowSection(
  espNowNodes: FlowNode[],
  graph?: FlowGraph,
  options?: EspNowSectionOptions
): EspNowSection {
  if (espNowNodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [], loop: [] };
  }

  const headers = [
    "#include <ESP8266WiFi.h>",
    "#include <espnow.h>",
    'extern "C" {\n#include <user_interface.h>\n}',
  ];

  const globals: string[] = [
    "// --- ESP8266 ESP-NOW Interrupt-Safe RX Mailbox (Fixed Buffer, Zero VLAs) ---",
    'char espNowRxBuf[251] = "";',
    "uint8_t espNowRxMac[6] = {0};",
    "volatile bool espNowRxPending = false;",
  ];

  const functions: string[] = [
    "void onEspNowDataSent(uint8_t *mac_addr, uint8_t sendStatus) {",
    "  if (mac_addr) {",
    '    Serial.printf("[ESP-NOW] Packet sent to %02X:%02X:%02X:%02X:%02X:%02X - Status: %s\\n",',
    "      mac_addr[0], mac_addr[1], mac_addr[2], mac_addr[3], mac_addr[4], mac_addr[5],",
    '      sendStatus == 0 ? "SUCCESS (ACK)" : "FAIL (NO_ACK)");',
    "  }",
    "}\n",
    "void onEspNowDataRecv(uint8_t *src_mac, uint8_t *data, uint8_t len) {",
    "  if (!data || len == 0) return;",
    "  size_t copyLen = (size_t)len;",
    "  if (copyLen >= sizeof(espNowRxBuf)) copyLen = sizeof(espNowRxBuf) - 1;",
    "  noInterrupts();",
    "  memcpy(espNowRxBuf, data, copyLen);",
    "  espNowRxBuf[copyLen] = '\\0';",
    "  if (src_mac) memcpy(espNowRxMac, src_mac, 6);",
    "  else memset(espNowRxMac, 0, 6);",
    "  espNowRxPending = true;",
    "  interrupts();",
    "}\n",
  ];

  const peerMeta = espNowNodes.map((node) => {
    const cleanId = sanitizeId(node.id);
    const role = node.data.espNowRole ?? "both";
    const parsed = parseMac(node.data.peerMac);
    const rawChannel = Number(node.data.channel ?? 1);
    const channel = Math.max(1, Math.min(13, Number.isFinite(rawChannel) ? Math.round(rawChannel) : 1));
    return { node, cleanId, role, channel, ...parsed };
  });

  peerMeta.forEach((p, idx) => {
    globals.push(
      `// --- ESP8266 ESP-NOW Peer Configuration (${p.cleanId}, Role: ${p.role.toUpperCase()}) ---`,
      `uint8_t PEER_MAC_${p.cleanId}[6] = { ${p.bytesExpr} };`
    );
    if (idx === 0 || (p.role !== "receiver" && !options?.hasWifi)) {
      globals.push(`const uint8_t ESPNOW_CHANNEL_${p.cleanId} = ${p.channel};`);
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
        "  uint8_t txBuf[250];",
        "  memcpy(txBuf, payload, sendLen);",
        `  int res = esp_now_send(PEER_MAC_${p.cleanId}, txBuf, (int)sendLen);`,
        "  return (res == 0);",
        "}\n"
      );
    }
  });

  const allSenders = peerMeta.every((p) => p.role === "sender");
  const allReceivers = peerMeta.every((p) => p.role === "receiver");
  const selfRole = allSenders
    ? "ESP_NOW_ROLE_CONTROLLER"
    : allReceivers
      ? "ESP_NOW_ROLE_SLAVE"
      : "ESP_NOW_ROLE_COMBO";

  const firstPeer = peerMeta[0];
  const setup: string[] = [
    "  // --- ESP8266 ESP-NOW Setup ---",
    "  WiFi.persistent(false);",
    "  WiFi.mode(WIFI_STA);",
  ];
  if (!options?.hasWifi) {
    setup.push(
      "  WiFi.disconnect();",
      `  wifi_set_channel(ESPNOW_CHANNEL_${firstPeer.cleanId});`
    );
  }
  setup.push(
    "  if (esp_now_init() != 0) {",
    '    Serial.println("[ESP-NOW] Error initializing ESP-NOW protocol!");',
    "  } else {",
    `    esp_now_set_self_role(${selfRole});`,
    `    Serial.printf("[ESP-NOW] Initialized on 2.4GHz Channel %u. MAC: %s\\n", (unsigned int)ESPNOW_CHANNEL_${firstPeer.cleanId}, WiFi.macAddress().c_str());`,
    "    esp_now_register_send_cb(onEspNowDataSent);",
    "    esp_now_register_recv_cb(onEspNowDataRecv);"
  );

  for (const p of peerMeta) {
    if (p.role === "receiver") continue;
    const peerChannelExpr = options?.hasWifi ? "0" : `ESPNOW_CHANNEL_${p.cleanId}`;
    const peerRole = p.role === "sender" ? "ESP_NOW_ROLE_SLAVE" : "ESP_NOW_ROLE_COMBO";
    setup.push(
      `    if (esp_now_add_peer(PEER_MAC_${p.cleanId}, ${peerRole}, ${peerChannelExpr}, NULL, 0) == 0) {`,
      `      Serial.println("[ESP-NOW] Target peer '${p.cleanId}' registered successfully.");`,
      "    }"
    );
  }
  setup.push("  }");

  const loop: string[] = [];
  const rxPeers = peerMeta.filter((p) => p.role !== "sender");
  if (rxPeers.length > 0) {
    loop.push(
      "  // --- ESP8266 ESP-NOW RX Mailbox Dispatch ---",
      "  if (espNowRxPending) {",
      "    char espNowMsg[251];",
      "    uint8_t espNowSenderMac[6];",
      "    noInterrupts();",
      "    memcpy(espNowMsg, espNowRxBuf, sizeof(espNowMsg));",
      "    espNowMsg[sizeof(espNowMsg) - 1] = '\\0';",
      "    memcpy(espNowSenderMac, espNowRxMac, 6);",
      "    espNowRxPending = false;",
      "    interrupts();",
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
