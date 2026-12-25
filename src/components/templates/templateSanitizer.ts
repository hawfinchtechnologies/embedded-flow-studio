import type { FlowGraph, FlowNodeData } from "../../types/graph";

export interface SanitizationResult {
  sanitizedGraph: FlowGraph;
  credentialsRemoved: number;
  sanitizedFields: string[];
}

export function sanitizeFlowGraph(graph: FlowGraph): SanitizationResult {
  let credentialsRemoved = 0;
  const sanitizedFields: string[] = [];

  const sanitizeNodeData = (nodeData: FlowNodeData): FlowNodeData => {
    const data = { ...nodeData };

    if (data.ssid) {
      data.ssid = "YOUR_WIFI_SSID";
      credentialsRemoved++;
      sanitizedFields.push("Wi-Fi SSID");
    }
    if (data.password) {
      data.password = "YOUR_WIFI_PASSWORD";
      credentialsRemoved++;
      sanitizedFields.push("Wi-Fi Password");
    }
    if (data.mqttUsername) {
      delete data.mqttUsername;
      credentialsRemoved++;
      sanitizedFields.push("MQTT Username");
    }
    if (data.mqttPassword) {
      delete data.mqttPassword;
      credentialsRemoved++;
      sanitizedFields.push("MQTT Password");
    }
    if (data.caCert) {
      delete data.caCert;
      credentialsRemoved++;
      sanitizedFields.push("TLS CA Certificate");
    }
    if (data.clientCert) {
      delete data.clientCert;
      credentialsRemoved++;
      sanitizedFields.push("TLS Client Certificate");
    }
    if (data.clientKey) {
      delete data.clientKey;
      credentialsRemoved++;
      sanitizedFields.push("TLS Client Private Key");
    }
    if (data.otaPassword) {
      delete data.otaPassword;
      credentialsRemoved++;
      sanitizedFields.push("OTA Password");
    }

    const rec = data as Record<string, unknown>;
    if (rec.token || rec.mqttToken || rec.authToken || rec.apiKey) {
      delete rec.token;
      delete rec.mqttToken;
      delete rec.authToken;
      delete rec.apiKey;
      credentialsRemoved++;
      sanitizedFields.push("API / MQTT Token");
    }

    if (data.subflowNodes && Array.isArray(data.subflowNodes)) {
      data.subflowNodes = data.subflowNodes.map((subNode) => ({
        ...subNode,
        data: sanitizeNodeData(subNode.data),
      }));
    }

    return data;
  };

  const sanitizedNodes = graph.nodes.map((node) => ({
    ...node,
    data: sanitizeNodeData(node.data),
  }));

  return {
    sanitizedGraph: {
      ...graph,
      nodes: sanitizedNodes,
    },
    credentialsRemoved,
    sanitizedFields: Array.from(new Set(sanitizedFields)),
  };
}

export function downloadSanitizedTemplate(graph: FlowGraph, title: string): SanitizationResult {
  const result = sanitizeFlowGraph(graph);
  const payload = {
    schemaVersion: "0.5.0",
    title,
    exportedAt: new Date().toISOString(),
    flow: result.sanitizedGraph,
  };

  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const safeTitle = title.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  link.download = `${safeTitle}.eflow.json`;
  link.click();
  URL.revokeObjectURL(url);

  return result;
}
