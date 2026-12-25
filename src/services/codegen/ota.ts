import type { FlowGraph, FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString, toMaskedArray } from "./utils";

export interface OtaSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export function sanitizeOtaId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateOtaSection(
  nodes: FlowNode[],
  graph?: FlowGraph,
  obfuscate = false,
  maskKey = 0x5a,
  profileInput?: TargetProfile
): OtaSection {
  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [], loop: [] };
  }

  const profile = profileInput ?? getTargetProfile(graph?.targetId);
  const defaultOtaPort = profile.isEsp8266 ? 8266 : 3232;
  const headerSet = new Set<string>();
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];
  const loop: string[] = [];

  for (const node of nodes) {
    const cleanId = sanitizeOtaId(node.id);
    const mode = node.data.otaMode ?? "arduino_ota";
    const rawPort = Number(node.data.otaPort ?? defaultOtaPort);
    const port = Math.max(1024, Math.min(65535, Number.isFinite(rawPort) ? Math.round(rawPort) : defaultOtaPort));
    const rawPass = String(node.data.otaPassword ?? (profile.isEsp8266 ? "esp8266-flow-admin" : "esp32-flow-admin"));
    const rawEndpoint = String(node.data.httpEndpoint ?? "http://192.168.1.100:8080/firmware.bin");
    const escapedEndpoint = escapeCString(rawEndpoint);

    globals.push(
      `// --- OTA Update Service (${mode}): ${cleanId} ---`,
      `char otaStatus_${cleanId}[64] = "READY";`,
      `volatile bool otaStatusDirty_${cleanId} = false;`,
      `volatile bool otaTriggerPending_${cleanId} = false;`
    );

    functions.push(
      `void setOtaStatus_${cleanId}(const char* statusMsg) {`,
      "  if (!statusMsg) return;",
      `  strncpy(otaStatus_${cleanId}, statusMsg, sizeof(otaStatus_${cleanId}) - 1);`,
      `  otaStatus_${cleanId}[sizeof(otaStatus_${cleanId}) - 1] = '\\0';`,
      `  otaStatusDirty_${cleanId} = true;`,
      "}\n",
      `void triggerOtaCheck_${cleanId}() {`,
      `  otaTriggerPending_${cleanId} = true;`,
      "}\n"
    );

    if (mode === "arduino_ota") {
      headerSet.add("#include <ArduinoOTA.h>");
      if (obfuscate) {
        globals.push(
          `static const uint8_t OBF_OTA_PASS_${cleanId}[] = { ${toMaskedArray(rawPass, maskKey)} };`
        );
      }

      setup.push(
        `  // Initialize ArduinoOTA Flash Service on port ${port}`,
        `  ArduinoOTA.setPort(${port});`
      );
      if (obfuscate) {
        setup.push(
          "  {",
          `    String otaPass_${cleanId} = deobfuscateSecret(OBF_OTA_PASS_${cleanId}, sizeof(OBF_OTA_PASS_${cleanId}), MASK_KEY);`,
          `    ArduinoOTA.setPassword(otaPass_${cleanId}.c_str());`,
          "  }"
        );
      } else {
        setup.push(`  ArduinoOTA.setPassword("${escapeCString(rawPass)}");`);
      }

      setup.push(
        `  ArduinoOTA.onStart([]() { setOtaStatus_${cleanId}("FLASHING"); Serial.println("[OTA] Firmware update flashing started..."); });`,
        `  ArduinoOTA.onProgress([](unsigned int progress, unsigned int total) { unsigned int pct = (total > 0U) ? (progress * 100U / total) : 0U; Serial.printf("[OTA] Progress: %u%%\\n", pct); });`,
        `  ArduinoOTA.onEnd([]() { setOtaStatus_${cleanId}("COMPLETE"); Serial.println("[OTA] Firmware flashing COMPLETE. Rebooting..."); });`,
        `  ArduinoOTA.onError([](ota_error_t error) { char errBuf[32]; snprintf(errBuf, sizeof(errBuf), "ERROR_%u", (unsigned int)error); setOtaStatus_${cleanId}(errBuf); Serial.printf("[OTA] Error[%u] encountered\\n", (unsigned int)error); });`,
        `  ArduinoOTA.begin();`,
        `  setOtaStatus_${cleanId}("LISTENING");`,
        `  Serial.printf("[OTA] ArduinoOTA listening on port %d\\n", ${port});`
      );

      loop.push(
        `  ArduinoOTA.handle();`,
        `  if (otaTriggerPending_${cleanId}) {`,
        `    otaTriggerPending_${cleanId} = false;`,
        `    setOtaStatus_${cleanId}(WiFi.status() == WL_CONNECTED ? "LISTENING" : "NO_WIFI");`,
        `  }`
      );
    } else {
      const isHttps = rawEndpoint.trim().toLowerCase().startsWith("https://");
      const otaCaCert = node.data.caCert?.trim() ?? "";
      const hasPinnedCa =
        isHttps &&
        otaCaCert.includes("-----BEGIN CERTIFICATE-----") &&
        otaCaCert.includes("-----END CERTIFICATE-----");
      if (profile.isEsp8266) {
        headerSet.add("#include <ESP8266httpUpdate.h>");
        if (isHttps) {
          headerSet.add("#include <WiFiClientSecureBearSSL.h>");
          if (hasPinnedCa) headerSet.add("#include <time.h>");
        } else {
          headerSet.add("#include <WiFiClient.h>");
        }
      } else {
        headerSet.add("#include <HTTPUpdate.h>");
        headerSet.add(isHttps ? "#include <WiFiClientSecure.h>" : "#include <WiFiClient.h>");
      }

      const hasTrigger = Boolean(graph?.edges.some((e) => e.target === node.id));
      const rawPollMs = Number(node.data.pollIntervalMs ?? node.data.intervalMs ?? 60000);
      const pollMs = Math.max(5000, Number.isFinite(rawPollMs) ? Math.round(rawPollMs) : 60000);

      globals.push(`static const char* HTTP_OTA_URL_${cleanId} = "${escapedEndpoint}";`);
      if (hasPinnedCa) {
        const safePem = otaCaCert.replace(/\)PEM"/g, ')PEM_SAFE"');
        globals.push(`static const char OTA_CA_CERT_${cleanId}[] PROGMEM = R"PEM(${safePem})PEM";`);
        if (profile.isEsp8266) {
          globals.push(`BearSSL::X509List otaCaCertList_${cleanId}(OTA_CA_CERT_${cleanId});`);
        }
      }
      if (!hasTrigger) {
        globals.push(`unsigned long lastHttpOtaCheck_${cleanId} = 0;`);
      }

      const otaClientLines = profile.isEsp8266
        ? isHttps
          ? hasPinnedCa
            ? [
                '  if (time(nullptr) < 1700000000L) { configTime(0, 0, "pool.ntp.org", "time.nist.gov"); unsigned long t0 = millis(); while (time(nullptr) < 1700000000L && (millis() - t0) < 10000UL) { delay(200); } }',
                "  BearSSL::WiFiClientSecure otaClient;",
                "  otaClient.setBufferSizes(1024, 1024);",
                `  otaClient.setTrustAnchors(&otaCaCertList_${cleanId});`,
              ]
            : ["  BearSSL::WiFiClientSecure otaClient;", "  otaClient.setBufferSizes(1024, 1024);", "  otaClient.setInsecure();"]
          : ["  WiFiClient otaClient;"]
        : isHttps
          ? hasPinnedCa
            ? ["  WiFiClientSecure otaClient;", `  otaClient.setCACert(OTA_CA_CERT_${cleanId});`]
            : ["  WiFiClientSecure otaClient;", "  otaClient.setInsecure();"]
          : ["  WiFiClient otaClient;"];
      const updaterObj = profile.isEsp8266 ? "ESPhttpUpdate" : "httpUpdate";

      functions.push(
        `void checkHttpOtaUpdate_${cleanId}() {`,
        `  if (WiFi.status() != WL_CONNECTED) {`,
        `    setOtaStatus_${cleanId}("NO_WIFI");`,
        `    return;`,
        `  }`,
        `  setOtaStatus_${cleanId}("CHECKING");`,
        `  Serial.printf("[OTA] Polling HTTP binary endpoint: %s\\n", HTTP_OTA_URL_${cleanId});`,
        ...otaClientLines,
        `  t_httpUpdate_return ret = ${updaterObj}.update(otaClient, HTTP_OTA_URL_${cleanId});`,
        `  if (ret == HTTP_UPDATE_OK) {`,
        `    setOtaStatus_${cleanId}("UPDATED");`,
        `    Serial.println("[OTA] HTTP Update successfully flashed!");`,
        `  } else if (ret == HTTP_UPDATE_NO_UPDATES) {`,
        `    setOtaStatus_${cleanId}("UP_TO_DATE");`,
        `    Serial.println("[OTA] Device firmware is already up to date.");`,
        `  } else {`,
        `    char errBuf[32];`,
        `    snprintf(errBuf, sizeof(errBuf), "ERROR_%d", ${updaterObj}.getLastError());`,
        `    setOtaStatus_${cleanId}(errBuf);`,
        `    Serial.printf("[OTA] HTTP Update failed (%d): %s\\n", ${updaterObj}.getLastError(), ${updaterObj}.getLastErrorString().c_str());`,
        `  }`,
        `}\n`
      );

      if (hasTrigger) {
        loop.push(
          `  if (otaTriggerPending_${cleanId}) {`,
          `    otaTriggerPending_${cleanId} = false;`,
          `    checkHttpOtaUpdate_${cleanId}();`,
          `  }`
        );
      } else {
        loop.push(
          `  if (otaTriggerPending_${cleanId} || (now - lastHttpOtaCheck_${cleanId} >= ${pollMs}UL)) {`,
          `    otaTriggerPending_${cleanId} = false;`,
          `    lastHttpOtaCheck_${cleanId} = now;`,
          `    checkHttpOtaUpdate_${cleanId}();`,
          `  }`
        );
      }
    }
  }

  return {
    headers: Array.from(headerSet),
    globals,
    setup,
    functions,
    loop,
  };
}
