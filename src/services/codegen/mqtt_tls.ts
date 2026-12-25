import type { FlowGraph, FlowNode } from "../../types/graph";
import { generateEsp8266MqttTlsSection } from "./esp8266_mqtt_tls";
import { collectMultiGpioMqttDestinations, getMqttTlsBufferSizing } from "./gpio_mqtt_batch";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString, toMaskedArray } from "./utils";

export interface MqttTlsSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
  loop: string[];
}

export function sanitizeMqttTlsId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function toSafePemRawLiteral(pem: string): string {
  const sanitized = pem.trim().replace(/\)PEM"/g, ')PEM_SAFE"');
  return `R"PEM(${sanitized})PEM"`;
}

export function generateMqttTlsSection(
  nodes: FlowNode[],
  obfuscate = false,
  graph?: FlowGraph,
  maskKey = 0x5a,
  profileInput?: TargetProfile
): MqttTlsSection {
  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [], loop: [] };
  }

  const profile = profileInput ?? getTargetProfile(graph?.targetId);
  if (profile.isEsp8266) {
    return generateEsp8266MqttTlsSection(nodes, obfuscate, graph, maskKey, profile);
  }
  const cidPrefix = escapeCString(`${profile.clientIdPrefix}TLS-`);

  const headerSet = new Set<string>([
    "#include <WiFiClientSecure.h>",
    "#include <PubSubClient.h>",
  ]);
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];
  const loop: string[] = [];
  const gpioBatchMap = graph ? collectMultiGpioMqttDestinations(graph, false) : undefined;

  for (const node of nodes) {
    const cleanId = sanitizeMqttTlsId(node.id);
    const { lastPayloadSize, clientBufferSize } = getMqttTlsBufferSizing(gpioBatchMap?.get(node.id), false);
    const rawBroker = node.data.broker?.trim() || "a1b2c3d4.iot.us-east-1.amazonaws.com";
    const rawPort = Number(node.data.tlsPort ?? node.data.port ?? 8883);
    const port = Math.max(1, Math.min(65535, Number.isFinite(rawPort) ? Math.round(rawPort) : 8883));
    const rawTopic = node.data.topic?.trim() || "factory/edge/telemetry";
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
      `// --- Enterprise TLS MQTT: ${cleanId} ---`,
      `static const char CA_CERT_${cleanId}[] PROGMEM = ${toSafePemRawLiteral(caCert)};`
    );

    if (hasMutualTls) {
      globals.push(
        `static const char CLIENT_CERT_${cleanId}[] PROGMEM = ${toSafePemRawLiteral(clientCert)};`,
        `static const char CLIENT_KEY_${cleanId}[] PROGMEM = ${toSafePemRawLiteral(clientKey)};`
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
      `WiFiClientSecure tlsClient_${cleanId};`,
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
        `  if (payload && copyLen > 0) {`,
        `    memcpy(mqttTlsRxBuf_${cleanId}, payload, copyLen);`,
        `  }`,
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
      `    String clientId = ${clientIdExpr};`,
      `    Serial.printf("[MQTT_TLS] Connecting to %s:%d (QoS %d)...\\n", ${hostLogExpr}, ${port}, ${qos});`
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
      functions.push(
        `    if (mqttTlsClient_${cleanId}.connect(clientId.c_str(), MQTT_TLS_USER_${cleanId}, MQTT_TLS_PASS_${cleanId})) {`
      );
    } else {
      functions.push(`    if (mqttTlsClient_${cleanId}.connect(clientId.c_str())) {`);
    }

    functions.push(
      `      Serial.printf("[MQTT_TLS] Secure mutual TLS session established! (IP: %s, RSSI: %d dBm)\\n", WiFi.localIP().toString().c_str(), (int)WiFi.RSSI());`
    );
    if (hasOutgoing) {
      if (obfuscate) {
        functions.push(
          `      String subTopic = deobfuscateSecret(OBF_MQTT_TLS_TOPIC_${cleanId}, sizeof(OBF_MQTT_TLS_TOPIC_${cleanId}), MASK_KEY);`,
          `      mqttTlsClient_${cleanId}.subscribe(subTopic.c_str(), ${subQos});`,
          `      Serial.printf("[MQTT_TLS] Subscribed to %s (QoS %d)\\n", subTopic.c_str(), ${subQos});`
        );
      } else {
        functions.push(
          `      mqttTlsClient_${cleanId}.subscribe(MQTT_TLS_TOPIC_${cleanId}, ${subQos});`,
          `      Serial.printf("[MQTT_TLS] Subscribed to %s (QoS %d)\\n", MQTT_TLS_TOPIC_${cleanId}, ${subQos});`
        );
      }
    }
    functions.push(
      `    } else {`,
      `      Serial.printf("[MQTT_TLS] Connect failed, rc=%d\\n", mqttTlsClient_${cleanId}.state());`,
      `    }`,
      `  }`,
      `}`,
      ``,
      `void cacheMqttTlsPayload_${cleanId}(const char* payload) {`,
      `  if (!payload) return;`,
      `  strncpy(mqttTlsLastPayload_${cleanId}, payload, sizeof(mqttTlsLastPayload_${cleanId}) - 1);`,
      `  mqttTlsLastPayload_${cleanId}[sizeof(mqttTlsLastPayload_${cleanId}) - 1] = '\\0';`,
      `  mqttTlsHasPayload_${cleanId} = true;`,
      `}`,
      ``,
      `void triggerMqttTlsPublish_${cleanId}() {`,
      `  mqttTlsTriggerPending_${cleanId} = true;`,
      `}`,
      ``,
      `void publishMqttTls_${cleanId}(const char* payload) {`,
      `  if (!payload) return;`,
      `  if (mqttTlsClient_${cleanId}.connected()) {`,
      ...(obfuscate
        ? [
            `    String topicStr = deobfuscateSecret(OBF_MQTT_TLS_TOPIC_${cleanId}, sizeof(OBF_MQTT_TLS_TOPIC_${cleanId}), MASK_KEY);`,
            `    mqttTlsClient_${cleanId}.publish(topicStr.c_str(), payload);`,
            `    Serial.printf("[MQTT_TLS] Telemetry published to %s (QoS %d)\\n", topicStr.c_str(), ${qos});`,
          ]
        : [
            `    mqttTlsClient_${cleanId}.publish(MQTT_TLS_TOPIC_${cleanId}, payload);`,
            `    Serial.printf("[MQTT_TLS] Telemetry published to %s (QoS %d)\\n", MQTT_TLS_TOPIC_${cleanId}, ${qos});`,
          ]),
      `  }`,
      `}\n`
    );

    setup.push(
      `  // Initialize Secure Mutual TLS Client ${cleanId}`,
      `  tlsClient_${cleanId}.setCACert(CA_CERT_${cleanId});`
    );
    if (hasMutualTls) {
      setup.push(
        `  tlsClient_${cleanId}.setCertificate(CLIENT_CERT_${cleanId});`,
        `  tlsClient_${cleanId}.setPrivateKey(CLIENT_KEY_${cleanId});`
      );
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
    if (hasOutgoing) {
      setup.push(`  mqttTlsClient_${cleanId}.setCallback(onMqttTlsMsg_${cleanId});`);
    }
    if (keepAlive !== undefined && keepAlive > 0) {
      setup.push(`  mqttTlsClient_${cleanId}.setKeepAlive(${keepAlive});`);
    }

    loop.push(
      `  if (WiFi.status() == WL_CONNECTED) {`,
      `    checkMqttTlsConnection_${cleanId}();`,
      `    mqttTlsClient_${cleanId}.loop();`,
      `  }`
    );
  }

  return {
    headers: Array.from(headerSet),
    globals,
    setup,
    functions,
    loop,
  };
}
