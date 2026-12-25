import type { FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString, toMaskedArray } from "./utils";

export function getMqttPubFuncName(nodeId: string): string {
  return `publishMqtt_${nodeId.replace(/[^a-zA-Z0-9_]/g, "_")}`;
}

export function generateMqttPublishers(
  pubNodes: FlowNode[],
  obfuscate: boolean,
  maskKey: number,
  profileInput?: TargetProfile
): {
  globals: string[];
  functions: string[];
} {
  if (pubNodes.length === 0) {
    return { globals: [], functions: [] };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  const defaultTopic = `${profile.id}/stats`;
  const globals: string[] = [];
  const functions: string[] = [];

  pubNodes.forEach((node, idx) => {
    const topic = node.data.topic || defaultTopic;
    const fnName = getMqttPubFuncName(node.id);
    const obfVar = idx === 0 ? "OBF_MQTT_TOPIC" : `OBF_MQTT_TOPIC_${idx}`;
    const plainVar = idx === 0 ? "MQTT_TOPIC" : `MQTT_TOPIC_${idx}`;

    if (obfuscate) {
      globals.push(`static const uint8_t ${obfVar}[] = { ${toMaskedArray(topic, maskKey)} };`);
      functions.push(
        `bool ${fnName}(const char* payload) {`,
        `  if (!mqttClient.connected() || payload == nullptr) return false;`,
        `  String s_topic = deobfuscateSecret(${obfVar}, sizeof(${obfVar}), MASK_KEY);`,
        `  bool ok = mqttClient.publish(s_topic.c_str(), payload);`,
        `  Serial.printf("[MQTT TX] %s -> %s (%s)\\n", s_topic.c_str(), payload, ok ? "OK" : "FAIL");`,
        `  return ok;`,
        `}\n`
      );
    } else {
      globals.push(`const char* ${plainVar} = "${escapeCString(topic)}";`);
      functions.push(
        `bool ${fnName}(const char* payload) {`,
        `  if (!mqttClient.connected() || payload == nullptr) return false;`,
        `  bool ok = mqttClient.publish(${plainVar}, payload);`,
        `  Serial.printf("[MQTT TX] %s -> %s (%s)\\n", ${plainVar}, payload, ok ? "OK" : "FAIL");`,
        `  return ok;`,
        `}\n`
      );
    }
  });

  return { globals, functions };
}

export interface MqttSubscription {
  nodeId: string;
  topic: string;
  qos: number;
}

export function getMqttSubscriptions(subNodes: FlowNode[]): MqttSubscription[] {
  return subNodes.map((n) => ({
    nodeId: n.id,
    topic: n.data.topic || "esp32/commands",
    qos: n.data.qos ?? 0,
  }));
}

export function generateMqttSubscriptions(
  subNodes: FlowNode[],
  obfuscate: boolean,
  maskKey: number,
  profileInput?: TargetProfile
): {
  globals: string[];
  subscribeCalls: string[];
} {
  if (subNodes.length === 0) {
    return { globals: [], subscribeCalls: [] };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  const defaultTopic = `${profile.id}/commands`;
  const globals: string[] = [];
  const subscribeCalls: string[] = [];

  subNodes.forEach((node, idx) => {
    const topic = node.data.topic || defaultTopic;
    const qos = node.data.qos ?? 0;
    const topicVar = `MQTT_SUB_TOPIC_${idx}`;

    if (obfuscate) {
      const bytes = Array.from(topic).map((c) => c.charCodeAt(0) ^ maskKey);
      const hex = bytes.map((b) => `0x${b.toString(16).padStart(2, "0").toUpperCase()}`).join(", ");
      const obfVar = `OBF_SUB_TOPIC_${idx}`;
      globals.push(`static const uint8_t ${obfVar}[] = { ${hex} };`);
      subscribeCalls.push(
        `      {`,
        `        String s_sub = deobfuscateSecret(${obfVar}, sizeof(${obfVar}), MASK_KEY);`,
        `        mqttClient.subscribe(s_sub.c_str(), ${qos});`,
        `        Serial.printf("[MQTT] Subscribed to '%s' (QoS ${qos})\\n", s_sub.c_str());`,
        `      }`
      );
    } else {
      globals.push(`const char* ${topicVar} = "${escapeCString(topic)}";`);
      subscribeCalls.push(
        `      mqttClient.subscribe(${topicVar}, ${qos});`,
        `      Serial.printf("[MQTT] Subscribed to '%s' (QoS ${qos})\\n", ${topicVar});`
      );
    }
  });

  return { globals, subscribeCalls };
}

export interface MqttConnectionOptions {
  mqttPubNode?: FlowNode;
  mqttSubNodes: FlowNode[];
  obfuscate: boolean;
  maskKey: number;
  subscribeCalls: string[];
  clientIdPrefix?: string;
}

export interface MqttConnectionSection {
  globals: string[];
  functions: string[];
  setup: string[];
}

export function generateMqttConnectionSection(options: MqttConnectionOptions): MqttConnectionSection {
  const user =
    options.mqttPubNode?.data.mqttUsername?.trim() ||
    options.mqttSubNodes.find((n) => n.data.mqttUsername?.trim())?.data.mqttUsername?.trim() ||
    "";
  const pass =
    options.mqttPubNode?.data.mqttPassword?.trim() ||
    options.mqttSubNodes.find((n) => n.data.mqttPassword?.trim())?.data.mqttPassword?.trim() ||
    "";
  const customClientId =
    options.mqttPubNode?.data.clientId?.trim() ||
    options.mqttSubNodes.find((n) => n.data.clientId?.trim())?.data.clientId?.trim() ||
    "";
  const keepAlive =
    options.mqttPubNode?.data.keepAlive ??
    options.mqttSubNodes.find((n) => n.data.keepAlive !== undefined)?.data.keepAlive;

  const globals: string[] = [];
  if (options.obfuscate) {
    if (user) {
      const bytesU = Array.from(user).map((c) => c.charCodeAt(0) ^ options.maskKey);
      const hexU = bytesU.map((b) => `0x${b.toString(16).padStart(2, "0").toUpperCase()}`).join(", ");
      globals.push(`static const uint8_t OBF_MQTT_USER[]      = { ${hexU} };`);

      const bytesP = Array.from(pass).map((c) => c.charCodeAt(0) ^ options.maskKey);
      const hexP = bytesP.map((b) => `0x${b.toString(16).padStart(2, "0").toUpperCase()}`).join(", ");
      globals.push(`static const uint8_t OBF_MQTT_PASS[]      = { ${hexP} };`);
    }
    if (customClientId) {
      const bytesC = Array.from(customClientId).map((c) => c.charCodeAt(0) ^ options.maskKey);
      const hexC = bytesC.map((b) => `0x${b.toString(16).padStart(2, "0").toUpperCase()}`).join(", ");
      globals.push(`static const uint8_t OBF_MQTT_CLIENT_ID[] = { ${hexC} };`);
    }
  } else {
    if (user) {
      globals.push(`const char* MQTT_USER = "${escapeCString(user)}";`);
      globals.push(`const char* MQTT_PASS = "${escapeCString(pass)}";`);
    }
    if (customClientId) {
      globals.push(`const char* MQTT_CLIENT_ID = "${escapeCString(customClientId)}";`);
    }
  }

  const connLines: string[] = [
    "void checkMqttConnection() {",
    "  if (WiFi.status() != WL_CONNECTED || mqttClient.connected()) return;",
    "  unsigned long now = millis();",
    "  if (now - lastMqttRetry > 5000) {",
    "    lastMqttRetry = now;",
  ];

  if (customClientId) {
    if (options.obfuscate) {
      connLines.push("    String clientId = deobfuscateSecret(OBF_MQTT_CLIENT_ID, sizeof(OBF_MQTT_CLIENT_ID), MASK_KEY);");
    } else {
      connLines.push("    String clientId = String(MQTT_CLIENT_ID);");
    }
  } else {
    const prefix = escapeCString(options.clientIdPrefix ?? "ESP32-");
    connLines.push(`    String clientId = "${prefix}" + String(random(0xffff), HEX);`);
  }

  if (options.obfuscate) {
    connLines.push(
      "    String s_broker = deobfuscateSecret(OBF_MQTT_BROKER, sizeof(OBF_MQTT_BROKER), MASK_KEY);",
      '    Serial.printf("[MQTT] Connecting to %s:%d...\\n", s_broker.c_str(), MQTT_PORT);'
    );
  } else {
    connLines.push('    Serial.printf("[MQTT] Connecting to %s:%d...\\n", MQTT_BROKER, MQTT_PORT);');
  }

  if (user) {
    if (options.obfuscate) {
      connLines.push(
        "    String s_user = deobfuscateSecret(OBF_MQTT_USER, sizeof(OBF_MQTT_USER), MASK_KEY);",
        "    String s_pass = deobfuscateSecret(OBF_MQTT_PASS, sizeof(OBF_MQTT_PASS), MASK_KEY);",
        "    if (mqttClient.connect(clientId.c_str(), s_user.c_str(), s_pass.c_str())) {"
      );
    } else {
      connLines.push("    if (mqttClient.connect(clientId.c_str(), MQTT_USER, MQTT_PASS)) {");
    }
  } else {
    connLines.push("    if (mqttClient.connect(clientId.c_str())) {");
  }

  connLines.push(
    '      Serial.printf("[MQTT] Connected to broker successfully! (IP: %s, RSSI: %d dBm)\\n", WiFi.localIP().toString().c_str(), (int)WiFi.RSSI());',
    ...options.subscribeCalls,
    "    } else {",
    '      Serial.printf("[MQTT] Connect failed, code=%d\\n", mqttClient.state());',
    "    }",
    "  }",
    "}\n"
  );

  const setup: string[] = [];
  if (keepAlive !== undefined && keepAlive > 0) {
    setup.push(`  mqttClient.setKeepAlive(${keepAlive});`);
  }

  return {
    globals,
    functions: [connLines.join("\n")],
    setup,
  };
}

