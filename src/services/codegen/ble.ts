import type { FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString } from "./utils";

export interface BleSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
}

export function sanitizeBleId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateBleSection(
  nodes: FlowNode[],
  profileInput?: TargetProfile
): BleSection {
  const headers = new Set<string>();
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];

  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [] };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  headers.add("#include <BLEDevice.h>");
  headers.add("#include <BLEServer.h>");
  headers.add("#include <BLEUtils.h>");
  headers.add("#include <BLE2902.h>");

  nodes.forEach((n) => {
    const cleanId = sanitizeBleId(n.id);
    const devName = escapeCString(n.data.deviceName || profile.bleName || "ESP32-Flow-BLE");
    const serviceUuid = escapeCString(n.data.serviceUuid || "4fafc201-1fb5-459e-8fcc-c5c9c331914b");
    const charUuid = escapeCString(n.data.charUuid || "beb5483e-36e1-4688-b7f5-ea07361b26a8");
    const notifyOnChange = n.data.notifyOnChange ?? true;
    const rawInterval = Number(n.data.notifyIntervalMs ?? 1000);
    const notifyIntervalMs = Math.max(
      10,
      Number.isFinite(rawInterval) ? Math.round(rawInterval) : 1000
    );

    globals.push(
      `// --- BLE GATT Server: ${cleanId} ---`,
      `static portMUX_TYPE bleMux_${cleanId} = portMUX_INITIALIZER_UNLOCKED;`,
      `BLEServer* pBleServer_${cleanId} = nullptr;`,
      `BLECharacteristic* pBleChar_${cleanId} = nullptr;`,
      `bool bleConnected_${cleanId} = false;`,
      `volatile bool bleWriteEvent_${cleanId} = false;`,
      `char bleWriteBuf_${cleanId}[128] = "";`,
      `char bleLastPayload_${cleanId}[160] = "";`,
      `bool bleHasSent_${cleanId} = false;`,
      `unsigned long bleLastNotifyMs_${cleanId} = 0;`,
      ``,
      `class BleServerCb_${cleanId}: public BLEServerCallbacks {`,
      `  void onConnect(BLEServer* pServer) { (void)pServer; bleConnected_${cleanId} = true; bleHasSent_${cleanId} = false; Serial.println("[BLE] Client connected"); }`,
      `  void onDisconnect(BLEServer* pServer) { (void)pServer; bleConnected_${cleanId} = false; Serial.println("[BLE] Client disconnected"); BLEDevice::startAdvertising(); }`,
      `};`,
      ``,
      `class BleCharCb_${cleanId}: public BLECharacteristicCallbacks {`,
      `  void onWrite(BLECharacteristic* pChar) {`,
      `    auto rxVal = pChar->getValue();`,
      `    if (rxVal.length() > 0) {`,
      `      portENTER_CRITICAL(&bleMux_${cleanId});`,
      `      strncpy(bleWriteBuf_${cleanId}, rxVal.c_str(), sizeof(bleWriteBuf_${cleanId}) - 1);`,
      `      bleWriteBuf_${cleanId}[sizeof(bleWriteBuf_${cleanId}) - 1] = '\\0';`,
      `      bleWriteEvent_${cleanId} = true;`,
      `      portEXIT_CRITICAL(&bleMux_${cleanId});`,
      `      Serial.printf("[BLE] Characteristic Write Received: %s\\n", bleWriteBuf_${cleanId});`,
      `    }`,
      `  }`,
      `};`
    );

    setup.push(
      `  // Initialize BLE GATT Server ${cleanId}`,
      `  BLEDevice::init("${devName}");`,
      `  pBleServer_${cleanId} = BLEDevice::createServer();`,
      `  pBleServer_${cleanId}->setCallbacks(new BleServerCb_${cleanId}());`,
      `  BLEService* pService_${cleanId} = pBleServer_${cleanId}->createService("${serviceUuid}");`,
      `  pBleChar_${cleanId} = pService_${cleanId}->createCharacteristic(`,
      `    "${charUuid}",`,
      `    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_NOTIFY`,
      `  );`,
      `  pBleChar_${cleanId}->addDescriptor(new BLE2902());`,
      `  pBleChar_${cleanId}->setCallbacks(new BleCharCb_${cleanId}());`,
      `  pService_${cleanId}->start();`,
      `  BLEAdvertising* pAdv_${cleanId} = BLEDevice::getAdvertising();`,
      `  pAdv_${cleanId}->addServiceUUID("${serviceUuid}");`,
      `  pAdv_${cleanId}->setScanResponse(true);`,
      `  pAdv_${cleanId}->setMinPreferred(0x06);`,
      `  BLEDevice::startAdvertising();`,
      `  Serial.println("[BLE] GATT Server advertising started");`
    );

    functions.push(
      `void notifyBle_${cleanId}(const char* payload) {`,
      `  if (!bleConnected_${cleanId} || !pBleChar_${cleanId} || !payload) return;`,
      `  unsigned long bleNow = millis();`,
      `  if (bleHasSent_${cleanId} && (bleNow - bleLastNotifyMs_${cleanId} < ${notifyIntervalMs}UL)) return;`,
      ...(notifyOnChange
        ? [`  if (bleHasSent_${cleanId} && strcmp(bleLastPayload_${cleanId}, payload) == 0) return;`]
        : []),
      `  strncpy(bleLastPayload_${cleanId}, payload, sizeof(bleLastPayload_${cleanId}) - 1);`,
      `  bleLastPayload_${cleanId}[sizeof(bleLastPayload_${cleanId}) - 1] = '\\0';`,
      `  bleHasSent_${cleanId} = true;`,
      `  bleLastNotifyMs_${cleanId} = bleNow;`,
      `  pBleChar_${cleanId}->setValue(payload);`,
      `  pBleChar_${cleanId}->notify();`,
      `  Serial.printf("[BLE] Broadcast notify: %s\\n", payload);`,
      `}\n`
    );
  });

  return {
    headers: Array.from(headers),
    globals,
    setup,
    functions,
  };
}
