import type { FlowNode } from "../../types/graph";
import type { TargetProfile } from "./target_profile";

export interface WifiSerialSection {
  globals: string[];
  functions: string[];
  setup: string[];
  loop: string[];
}

export function generateSerialSetupLines(profile: TargetProfile): string[] {
  if (profile.hasUsbNative) {
    return [
      "  Serial.begin(115200);",
      "  unsigned long serialWaitStart = millis();",
      "  while (!Serial && (millis() - serialWaitStart) < 3000UL) {",
      "    delay(10);",
      "  }",
      "  delay(200);",
      '  Serial.println("\\n--- [EMBEDDED FLOW STUDIO] Target Runtime Starting ---\\n");',
    ];
  }

  return [
    "  Serial.begin(115200);",
    "  delay(500);",
    '  Serial.println("\\n--- [EMBEDDED FLOW STUDIO] Target Runtime Starting ---\\n");',
  ];
}

export function generateWifiSection(
  wifiNode: FlowNode | undefined,
  obfuscate: boolean,
  profile: TargetProfile
): WifiSerialSection {
  if (!wifiNode) {
    return { globals: [], functions: [], setup: [], loop: [] };
  }

  const globals: string[] = ["bool wifiWasConnected = false;"];
  if (profile.hasUsbNative) {
    globals.push("bool lastSerialAttached = false;");
  }

  const functions: string[] = [
    "void logWifiStatus() {",
    "  if (WiFi.status() == WL_CONNECTED) {",
    '    Serial.printf("\\n[WIFI] Connected! IP: %s (RSSI: %d dBm)\\n", WiFi.localIP().toString().c_str(), (int)WiFi.RSSI());',
    "  } else {",
    '    Serial.printf("\\n[WIFI] Disconnected (Status: %d)\\n", (int)WiFi.status());',
    "  }",
    "}\n",
    "void setupWifi() {",
    "  delay(100);",
  ];

  if (profile.isEsp8266) {
    functions.push("  WiFi.persistent(false);");
  }

  if (obfuscate) {
    functions.push(
      "  String s_ssid = deobfuscateSecret(OBF_WIFI_SSID, sizeof(OBF_WIFI_SSID), MASK_KEY);",
      "  String s_pass = deobfuscateSecret(OBF_WIFI_PASS, sizeof(OBF_WIFI_PASS), MASK_KEY);",
      '  Serial.printf("\\n[WIFI] Connecting to \'%s\'...\\n", s_ssid.c_str());',
      "  WiFi.mode(WIFI_STA);",
      "  WiFi.begin(s_ssid.c_str(), s_pass.c_str());"
    );
  } else {
    functions.push(
      '  Serial.printf("\\n[WIFI] Connecting to \'%s\'...\\n", WIFI_SSID);',
      "  WiFi.mode(WIFI_STA);",
      "  WiFi.begin(WIFI_SSID, WIFI_PASS);"
    );
  }

  functions.push(
    "  int retries = 0;",
    "  while (WiFi.status() != WL_CONNECTED && retries < 40) { delay(500); Serial.print('.'); retries++; }",
    "  wifiWasConnected = (WiFi.status() == WL_CONNECTED);",
    "  if (wifiWasConnected) {",
    "    logWifiStatus();",
    "  } else {",
    '    Serial.printf("\\n[WIFI] Connection FAILED. Status: %d\\n", (int)WiFi.status());',
    "  }"
  );

  if (profile.hasUsbNative) {
    functions.push("  lastSerialAttached = (bool)Serial;");
  }
  functions.push("}\n");

  const loop: string[] = [
    "  bool wifiNowConnected = (WiFi.status() == WL_CONNECTED);",
    "  if (wifiNowConnected != wifiWasConnected) {",
    "    wifiWasConnected = wifiNowConnected;",
    "    logWifiStatus();",
    "  }",
    "  if (!wifiNowConnected) {",
    "    static unsigned long lastWifiRetry = 0;",
    "    if (now - lastWifiRetry > 10000UL) {",
    "      lastWifiRetry = now;",
    '      Serial.println("[WIFI] Reconnecting...");',
    "      WiFi.reconnect();",
    "    }",
    "  }",
  ];

  if (profile.hasUsbNative) {
    loop.push(
      "  bool serialAttachedNow = (bool)Serial;",
      "  if (serialAttachedNow && !lastSerialAttached) {",
      "    delay(100);",
      "    logWifiStatus();",
      "  }",
      "  lastSerialAttached = serialAttachedNow;"
    );
  }

  return {
    globals,
    functions,
    setup: ["  setupWifi();"],
    loop,
  };
}
