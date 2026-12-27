import type { FlowGraph, FlowNode } from "../../types/graph";
import { collectMultiGpioMqttDestinations, getMqttTlsBufferSizing } from "./gpio_mqtt_batch";
import type { MqttTlsSection } from "./mqtt_tls";
import type { TargetProfile } from "./target_profile";
import { escapeCString, toMaskedArray } from "./utils";

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function toSafePemRawLiteral(pem: string): string {
  const sanitized = pem.trim().replace(/\)PEM"/g, ')PEM_SAFE"');
  return `R"PEM(${sanitized})PEM"`;
}

export function generateEsp8266MqttTlsSection(
  nodes: FlowNode[],
  obfuscate: boolean,
  graph: FlowGraph | undefined,
  maskKey: number,
  profile: TargetProfile
): MqttTlsSection {
  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [], loop: [] };
  }

  const cidPrefix = escapeCString(`${profile.clientIdPrefix}TLS-`);
  const headers = [
    "#include <ESP8266WiFi.h>",
    "#include <WiFiClientSecureBearSSL.h>",
    "#include <PubSubClient.h>",
    "#include <time.h>",
  ];
  const globals: string[] = [];
  const setup: string[] = [
    "  // Sync NTP UTC clock before BearSSL X.509 certificate validity checks",
    "  syncNtpClockForTls();",
  ];
  const functions: string[] = [
    "bool syncNtpClockForTls() {",
    "  static bool ntpSynced = false;",
    "  if (ntpSynced && time(nullptr) >= 1700000000L) return true;",
    '  configTime(0, 0, "pool.ntp.org", "time.nist.gov");',
    "  unsigned long start = millis();",
    "  while (time(nullptr) < 1700000000L && (millis() - start) < 10000UL) {",
    "    delay(200);",
    "  }",
    "  ntpSynced = (time(nullptr) >= 1700000000L);",
    '  Serial.printf("[TLS] NTP clock sync %s\\n", ntpSynced ? "OK" : "TIMEOUT");',
    "  return ntpSynced;",
    "}\n",
  ];
  const loop: string[] = [];
  const gpioBatchMap = graph ? collectMultiGpioMqttDestinations(graph, true) : undefined;

  for (const node of nodes) {
    const cleanId = sanitizeId(node.id);
    const { lastPayloadSize, clientBufferSize } = getMqttTlsBufferSizing(gpioBatchMap?.get(node.id), true);
    const rawBroker = node.data.broker?.trim() || "a1b2c3d4.iot.us-east-1.amazonaws.com";
    const rawPort = Number(node.data.tlsPort ?? node.data.port ?? 8883);
    const port = Math.max(1, Math.min(65535, Number.isFinite(rawPort) ? Math.round(rawPort) : 8883));
    const rawTopic = node.data.topic?.trim() || "esp8266/edge/telemetry";
    const caCert = node.data.caCert ?? "-----BEGIN CERTIFICATE-----\n-----END CERTIFICATE-----";
    const clientCert = node.data.clientCert ?? "";
    const clientKey = node.data.clientKey ?? "";
    const rawUser = node.data.mqttUsername?.trim() ?? "";
    const rawPass = node.data.mqttPassword?.trim() ?? "";
    const rawClientId = node.data.clientId?.trim() ?? "";
    const keepAlive = node.data.keepAlive;
    const qos = node.data.qos === 1 || node.data.qos === 2 ? node.data.qos : 0;
    const subQos = Math.min(1, qos);
    const hasOutgoing = Boolean(graph?.edges.some((e) => e.source === node.id));
    const hasMutualTls = Boolean(clientCert.trim() && clientKey.trim());

    globals.push(
      `// --- ESP8266 BearSSL Enterprise TLS MQTT: ${cleanId} ---`,
      `static const char CA_CERT_${cleanId}[] PROGMEM = ${toSafePemRawLiteral(caCert)};`,
      `BearSSL::X509List caCertList_${cleanId}(CA_CERT_${cleanId});`
    );

    if (hasMutualTls) {
      globals.push(
        `static const char CLIENT_CERT_${cleanId}[] PROGMEM = ${toSafePemRawLiteral(clientCert)};`,
        `static const char CLIENT_KEY_${cleanId}[] PROGMEM = ${toSafePemRawLiteral(clientKey)};`,
        `BearSSL::X509List clientCertList_${cleanId}(CLIENT_CERT_${cleanId});`,
        `BearSSL::PrivateKey clientPrivKey_${cleanId}(CLIENT_KEY_${cleanId});`
      );
    }

    if (obfuscate) {
      globals.push(
        `static const uint8_t OBF_MQTT_TLS_BROKER_${cleanId}[] = { ${toMaskedArray(rawBroker, maskKey)} };`,
        `static const uint8_t OBF_MQTT_TLS_TOPIC_${cleanId}[] = { ${toMaskedArray(rawTopic, maskKey)} };`,
        `String mqttTlsBrokerHost_${cleanId};`
      );
      if (rawUser) {
        globals.push(`static const uint8_t OBF_MQTT_TLS_USER_${cleanId}[] = { ${toMaskedArray(rawUser, maskKey)} };`);
        if (rawPass) {
          globals.push(`static const uint8_t OBF_MQTT_TLS_PASS_${cleanId}[] = { ${toMaskedArray(rawPass, maskKey)} };`);
        }
      }
      if (rawClientId) {
        globals.push(`static const uint8_t OBF_MQTT_TLS_CID_${cleanId}[] = { ${toMaskedArray(rawClientId, maskKey)} };`);
      }
    } else {
      globals.push(
        `static const char* MQTT_TLS_BROKER_${cleanId} = "${escapeCString(rawBroker)}";`,
        `static const char* MQTT_TLS_TOPIC_${cleanId} = "${escapeCString(rawTopic)}";`
      );
      if (rawUser) {
        globals.push(
          `static const char* MQTT_TLS_USER_${cleanId} = "${escapeCString(rawUser)}";`,
          `static const char* MQTT_TLS_PASS_${cleanId} = "${escapeCString(rawPass)}";`
        );
      }
    }

    globals.push(
      `BearSSL::WiFiClientSecure tlsClient_${cleanId};`,
      `PubSubClient mqttTlsClient_${cleanId}(tlsClient_${cleanId});`,
      `unsigned long lastMqttTlsRetry_${cleanId} = 0;`,
      `char mqttTlsLastPayload_${cleanId}[${lastPayloadSize}] = "";`,
      `bool mqttTlsHasPayload_${cleanId} = false;`,
      `volatile bool mqttTlsTriggerPending_${cleanId} = false;`
    );

    if (hasOutgoing) {
      globals.push(
        `char mqttTlsRxBuf_${cleanId}[256] = "";`,
        `volatile bool mqttTlsRxPending_${cleanId} = false;`
      );
      functions.push(
        `void onMqttTlsMsg_${cleanId}(char* topic, byte* payload, unsigned int length) {`,
        `  (void)topic;`,
        `  unsigned int copyLen = length < (sizeof(mqttTlsRxBuf_${cleanId}) - 1) ? length : (unsigned int)(sizeof(mqttTlsRxBuf_${cleanId}) - 1);`,
        `  if (payload && copyLen > 0) { memcpy(mqttTlsRxBuf_${cleanId}, payload, copyLen); }`,
        `  mqttTlsRxBuf_${cleanId}[copyLen] = '\\0';`,
        `  mqttTlsRxPending_${cleanId} = true;`,
        `}\n`
      );
    }

    const clientIdExpr = rawClientId
      ? obfuscate
        ? `deobfuscateSecret(OBF_MQTT_TLS_CID_${cleanId}, sizeof(OBF_MQTT_TLS_CID_${cleanId}), MASK_KEY)`
        : `"${escapeCString(rawClientId)}"`
      : `"${cidPrefix}" + String(random(0xffff), HEX)`;
    const hostLogExpr = obfuscate ? `mqttTlsBrokerHost_${cleanId}.c_str()` : `MQTT_TLS_BROKER_${cleanId}`;

    functions.push(
      `void checkMqttTlsConnection_${cleanId}() {`,
      `  if (WiFi.status() != WL_CONNECTED || mqttTlsClient_${cleanId}.connected()) return;`,
      `  unsigned long now = millis();`,
      `  if (now - lastMqttTlsRetry_${cleanId} > 5000) {`,
      `    lastMqttTlsRetry_${cleanId} = now;`,
      `    syncNtpClockForTls();`,
      `    String clientId = ${clientIdExpr};`,
      `    Serial.printf("[MQTT_TLS] BearSSL connecting to %s:%d (QoS %d)...\\n", ${hostLogExpr}, ${port}, ${qos});`
    );

    if (rawUser && obfuscate) {
      functions.push(
        `    String tlsUser = deobfuscateSecret(OBF_MQTT_TLS_USER_${cleanId}, sizeof(OBF_MQTT_TLS_USER_${cleanId}), MASK_KEY);`,
        rawPass
          ? `    String tlsPass = deobfuscateSecret(OBF_MQTT_TLS_PASS_${cleanId}, sizeof(OBF_MQTT_TLS_PASS_${cleanId}), MASK_KEY);`
          : `    String tlsPass = "";`,
        `    if (mqttTlsClient_${cleanId}.connect(clientId.c_str(), tlsUser.c_str(), tlsPass.c_str())) {`
      );
    } else if (rawUser) {
      functions.push(`    if (mqttTlsClient_${cleanId}.connect(clientId.c_str(), MQTT_TLS_USER_${cleanId}, MQTT_TLS_PASS_${cleanId})) {`);
    } else {
      functions.push(`    if (mqttTlsClient_${cleanId}.connect(clientId.c_str())) {`);
    }

    functions.push(
      `      Serial.printf("[MQTT_TLS] BearSSL verified TLS session established! (IP: %s, RSSI: %d dBm)\\n", WiFi.localIP().toString().c_str(), (int)WiFi.RSSI());`
    );
    if (hasOutgoing) {
      if (obfuscate) {
        functions.push(
          `      String subTopic = deobfuscateSecret(OBF_MQTT_TLS_TOPIC_${cleanId}, sizeof(OBF_MQTT_TLS_TOPIC_${cleanId}), MASK_KEY);`,
          `      mqttTlsClient_${cleanId}.subscribe(subTopic.c_str(), ${subQos});`
        );
      } else {
        functions.push(`      mqttTlsClient_${cleanId}.subscribe(MQTT_TLS_TOPIC_${cleanId}, ${subQos});`);
      }
    }
    functions.push(
      `    } else { Serial.printf("[MQTT_TLS] Connect failed, rc=%d\\n", mqttTlsClient_${cleanId}.state()); }`,
      `  }`,
      `}\n`,
      `void cacheMqttTlsPayload_${cleanId}(const char* payload) {`,
      `  if (!payload) return;`,
      `  strncpy(mqttTlsLastPayload_${cleanId}, payload, sizeof(mqttTlsLastPayload_${cleanId}) - 1);`,
      `  mqttTlsLastPayload_${cleanId}[sizeof(mqttTlsLastPayload_${cleanId}) - 1] = '\\0';`,
      `  mqttTlsHasPayload_${cleanId} = true;`,
      `}\n`,
      `void triggerMqttTlsPublish_${cleanId}() { mqttTlsTriggerPending_${cleanId} = true; }\n`,
      `void publishMqttTls_${cleanId}(const char* payload) {`,
      `  if (!payload || !mqttTlsClient_${cleanId}.connected()) return;`,
      ...(obfuscate
        ? [
            `  String topicStr = deobfuscateSecret(OBF_MQTT_TLS_TOPIC_${cleanId}, sizeof(OBF_MQTT_TLS_TOPIC_${cleanId}), MASK_KEY);`,
            `  mqttTlsClient_${cleanId}.publish(topicStr.c_str(), payload);`,
          ]
        : [`  mqttTlsClient_${cleanId}.publish(MQTT_TLS_TOPIC_${cleanId}, payload);`]),
      `}\n`
    );

    setup.push(
      `  // Configure BearSSL pinned Root CA and bounded buffers for ESP8266 heap safety`,
      `  tlsClient_${cleanId}.setBufferSizes(1024, 1024);`,
      `  tlsClient_${cleanId}.setTrustAnchors(&caCertList_${cleanId});`
    );
    if (hasMutualTls) {
      setup.push(`  tlsClient_${cleanId}.setClientRSACert(&clientCertList_${cleanId}, &clientPrivKey_${cleanId});`);
    }
    if (obfuscate) {
      setup.push(
        `  mqttTlsBrokerHost_${cleanId} = deobfuscateSecret(OBF_MQTT_TLS_BROKER_${cleanId}, sizeof(OBF_MQTT_TLS_BROKER_${cleanId}), MASK_KEY);`,
        `  mqttTlsClient_${cleanId}.setServer(mqttTlsBrokerHost_${cleanId}.c_str(), ${port});`
      );
    } else {
      setup.push(`  mqttTlsClient_${cleanId}.setServer(MQTT_TLS_BROKER_${cleanId}, ${port});`);
    }
    setup.push(`  mqttTlsClient_${cleanId}.setBufferSize(${clientBufferSize});`);
    if (hasOutgoing) setup.push(`  mqttTlsClient_${cleanId}.setCallback(onMqttTlsMsg_${cleanId});`);
    if (keepAlive !== undefined && keepAlive > 0) setup.push(`  mqttTlsClient_${cleanId}.setKeepAlive(${keepAlive});`);

    loop.push(
      `  if (WiFi.status() == WL_CONNECTED) {`,
      `    checkMqttTlsConnection_${cleanId}();`,
      `    mqttTlsClient_${cleanId}.loop();`,
      `  }`
    );
  }

  return { headers, globals, setup, functions, loop };
}
