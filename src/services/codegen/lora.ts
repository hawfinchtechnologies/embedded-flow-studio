import type { FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";

export interface LoraSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
}

export function sanitizeLoraId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateLoraSection(
  nodes: FlowNode[],
  profileInput?: TargetProfile
): LoraSection {
  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [] };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  const headers = ["#include <SPI.h>", "#include <LoRa.h>"];
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];

  for (const node of nodes) {
    const cleanId = sanitizeLoraId(node.id);
    const freq = node.data.frequencyMhz ?? 915.0;
    const sf = node.data.spreadingFactor ?? 7;
    const bw = node.data.bandwidthKhz ?? 125.0;
    const cr = node.data.codingRate ?? 5;
    const txPwr = node.data.txPowerDbm ?? 17;
    const csPin = node.data.spiCsPin ?? profile.defaultPins.loraCs;
    const rstPin = node.data.resetPin ?? profile.defaultPins.loraRst;
    const irqPin = node.data.irqPin ?? profile.defaultPins.loraIrq;

    globals.push(
      `// --- LoRa P2P Transceiver: ${cleanId} ---`,
      `static const int PIN_LORA_CS_${cleanId} = ${csPin};`,
      `static const int PIN_LORA_RST_${cleanId} = ${rstPin};`,
      `static const int PIN_LORA_IRQ_${cleanId} = ${irqPin};`,
      `char loraRxBuf_${cleanId}[256] = "";`,
      `char loraTxBuf_${cleanId}[256] = "";`,
      `bool loraHasTxBuf_${cleanId} = false;`,
      `volatile bool loraTxTriggerPending_${cleanId} = false;`,
      `int loraRssi_${cleanId} = 0;`,
      `float loraSnr_${cleanId} = 0.0f;`
    );

    functions.push(
      `void cacheLoRaTx_${cleanId}(const char* msg) {`,
      `  if (!msg) return;`,
      `  strncpy(loraTxBuf_${cleanId}, msg, sizeof(loraTxBuf_${cleanId}) - 1);`,
      `  loraTxBuf_${cleanId}[sizeof(loraTxBuf_${cleanId}) - 1] = '\\0';`,
      `  loraHasTxBuf_${cleanId} = true;`,
      `}`,
      ``,
      `void triggerLoRaTx_${cleanId}() {`,
      `  loraTxTriggerPending_${cleanId} = true;`,
      `}`,
      ``,
      `void sendLoRaPacket_${cleanId}(const char* msg) {`,
      `  if (!msg) return;`,
      `  LoRa.beginPacket();`,
      `  LoRa.print(msg);`,
      `  LoRa.endPacket();`,
      `  Serial.printf("[LORA] Packet dispatched (%d bytes)\\n", (int)strlen(msg));`,
      `}`,
      ``,
      `bool pollLoRaRx_${cleanId}() {`,
      `  int packetSize = LoRa.parsePacket();`,
      `  if (!packetSize) return false;`,
      `  size_t idx = 0;`,
      `  while (LoRa.available() && idx < sizeof(loraRxBuf_${cleanId}) - 1) {`,
      `    loraRxBuf_${cleanId}[idx++] = (char)LoRa.read();`,
      `  }`,
      `  loraRxBuf_${cleanId}[idx] = '\\0';`,
      `  loraRssi_${cleanId} = LoRa.packetRssi();`,
      `  loraSnr_${cleanId} = LoRa.packetSnr();`,
      `  return true;`,
      `}\n`
    );

    setup.push(
      `  // Initialize Semtech SX1276/SX1278 LoRa on SPI (CS:${csPin}, RST:${rstPin}, IRQ:${irqPin})`,
      profile.isEsp8266
        ? `  SPI.begin(); // Fixed ESP8266 HSPI (MISO=12, MOSI=13, SCK=14)`
        : profile.runtimeEngine === "generic_arduino"
          ? `  SPI.begin();`
          : `  SPI.begin(${profile.defaultPins.spiClk}, ${profile.defaultPins.spiMiso}, ${profile.defaultPins.spiMosi}, PIN_LORA_CS_${cleanId});`,
      `  LoRa.setPins(PIN_LORA_CS_${cleanId}, PIN_LORA_RST_${cleanId}, PIN_LORA_IRQ_${cleanId});`,
      `  if (!LoRa.begin(${freq.toFixed(1)}E6)) {`,
      `    Serial.println("[LORA] Transceiver hardware init FAILED!");`,
      `  } else {`,
      `    LoRa.setSpreadingFactor(${sf});`,
      `    LoRa.setSignalBandwidth(${bw.toFixed(1)}E3);`,
      `    LoRa.setCodingRate4(${cr});`,
      `    LoRa.setTxPower(${txPwr});`,
      `    Serial.printf("[LORA] Initialized @ %.1f MHz, SF%d, BW%.0f kHz, %d dBm\\n", ${freq.toFixed(1)}, ${sf}, ${bw.toFixed(1)}, ${txPwr});`,
      `  }`
    );
  }

  return { headers, globals, setup, functions };
}
