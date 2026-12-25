import type { FlowGraph, FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString } from "./utils";
import { routeDownstreamSignal } from "./signal_router";

export function generateWebServerSection(
  webServerNode?: FlowNode,
  graph?: FlowGraph,
  profileInput?: TargetProfile
): {
  headers: string[];
  globals: string[];
  setup: string[];
  loop: string[];
} {
  if (!webServerNode) {
    return { headers: [], globals: [], setup: [], loop: [] };
  }

  const profile = profileInput ?? getTargetProfile(graph?.targetId);
  const rawPort = Number(webServerNode.data.webPort ?? 80);
  const port = Math.max(1, Math.min(65535, Number.isFinite(rawPort) ? Math.round(rawPort) : 80));
  const defaultTitle = profile.id === "esp32" ? "ESP32 Live Studio" : `${profile.displayName} Live Studio`;
  const title = webServerNode.data.webTitle ?? defaultTitle;
  const mdnsHost = escapeCString(profile.mdnsHost);
  const enableRest = webServerNode.data.enableRestApi ?? true;
  const hasOutgoing = Boolean(graph?.edges.some((e) => e.source === webServerNode.id));

  const headers = profile.isEsp8266
    ? ["#include <ESP8266WebServer.h>", "#include <ESP8266mDNS.h>"]
    : ["#include <WebServer.h>", "#include <ESPmDNS.h>"];

  const serverClass = profile.isEsp8266 ? "ESP8266WebServer" : "WebServer";
  const globals = [
    `${serverClass} webServer(${port});`,
    `const char* WEB_DASHBOARD_TITLE = "${escapeCString(title)}";`,
    `char webLatestTelemetry[160] = "N/A";`,
    `volatile bool webTriggerPending = false;`,
    `bool webToggleState = false;`,
    `char webTriggerPayload[128] = "0";`,
    "",
    "String htmlEscapeWeb(const char* src) {",
    "  String out;",
    "  if (!src) return out;",
    "  for (const char* p = src; *p; ++p) {",
    "    if (*p == '&') out += \"&amp;\";",
    "    else if (*p == '<') out += \"&lt;\";",
    "    else if (*p == '>') out += \"&gt;\";",
    "    else if (*p == '\"') out += \"&quot;\";",
    "    else if (*p == '\\'') out += \"&#39;\";",
    "    else out += *p;",
    "  }",
    "  return out;",
    "}",
    "",
    "String jsonEscapeWeb(const char* src) {",
    "  String out;",
    "  if (!src) return out;",
    "  for (const char* p = src; *p; ++p) {",
    "    unsigned char c = (unsigned char)(*p);",
    "    if (c == '\\\\') out += \"\\\\\\\\\";",
    "    else if (c == '\"') out += \"\\\\\\\"\";",
    "    else if (c == '\\n') out += \"\\\\n\";",
    "    else if (c == '\\r') out += \"\\\\r\";",
    "    else if (c == '\\t') out += \"\\\\t\";",
    "    else if (c >= 0x20) out += (char)c;",
    "  }",
    "  return out;",
    "}",
    "",
    "void updateWebTelemetry(const char* val) {",
    "  if (!val) return;",
    "  strncpy(webLatestTelemetry, val, sizeof(webLatestTelemetry) - 1);",
    "  webLatestTelemetry[sizeof(webLatestTelemetry) - 1] = '\\0';",
    "}",
    "",
    "void handleRoot() {",
    `  String safeTitle = htmlEscapeWeb(WEB_DASHBOARD_TITLE);`,
    `  String safeTelemetry = htmlEscapeWeb(webLatestTelemetry);`,
    `  String html = "<!DOCTYPE html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>";`,
    `  html += "<title>" + safeTitle + "</title>";`,
    `  html += "<style>body{background:#0b0d13;color:#f5f6f8;font-family:-apple-system,sans-serif;padding:24px;margin:0}";`,
    `  html += ".card{background:#131620;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:20px;max-width:420px;margin:0 auto;box-shadow:0 8px 32px rgba(0,0,0,0.5)}";`,
    `  html += "h1{font-size:18px;margin-top:0;color:#0a84ff}.stat{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13px}";`,
    `  html += ".btn{background:#0a84ff;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:600;cursor:pointer;width:100%;margin-top:10px}";`,
    `  html += ".btn-alt{background:#30d158;color:#0b0d13}</style></head><body><div class='card'>";`,
    `  html += "<h1>" + safeTitle + "</h1>";`,
    `  html += "<div class='stat'><span>Status</span><span style='color:#30d158'>ONLINE</span></div>";`,
    `  html += "<div class='stat'><span>Latest Telemetry</span><span>" + safeTelemetry + "</span></div>";`,
    `  html += "<div class='stat'><span>Free SRAM</span><span>" + String(ESP.getFreeHeap() / 1024) + " KB</span></div>";`,
    `  html += "<div class='stat'><span>Uptime</span><span>" + String(millis() / 1000) + "s</span></div>";`,
    ...(enableRest || hasOutgoing
      ? [
          `  html += "<button class='btn btn-alt' onclick=\\"fetch('/api/toggle',{method:'POST'}).then(function(){location.reload();})\\">Toggle / Trigger</button>";`,
        ]
      : []),
    `  html += "<button class='btn' onclick='location.reload()'>Refresh Telemetry</button>";`,
    `  html += "</div></body></html>";`,
    `  webServer.send(200, "text/html", html);`,
    "}",
  ];

  if (enableRest) {
    globals.push(
      "",
      "void handleApiStatus() {",
      `  String json = "{\\"status\\":\\"online\\",\\"freeHeap\\":" + String(ESP.getFreeHeap()) + ",\\"uptime\\":" + String(millis() / 1000) + ",\\"telemetry\\":\\"" + jsonEscapeWeb(webLatestTelemetry) + "\\"}";`,
      `  webServer.send(200, "application/json", json);`,
      "}"
    );
  }

  if (enableRest || hasOutgoing) {
    globals.push(
      "",
      "void handleApiToggle() {",
      `  if (webServer.hasArg("cmd")) {`,
      `    String cmd = webServer.arg("cmd");`,
      `    strncpy(webTriggerPayload, cmd.c_str(), sizeof(webTriggerPayload) - 1);`,
      `    webTriggerPayload[sizeof(webTriggerPayload) - 1] = '\\0';`,
      `  } else {`,
      `    webToggleState = !webToggleState;`,
      `    strncpy(webTriggerPayload, webToggleState ? "1" : "0", sizeof(webTriggerPayload) - 1);`,
      `    webTriggerPayload[sizeof(webTriggerPayload) - 1] = '\\0';`,
      `  }`,
      `  webTriggerPending = true;`,
      `  String json = "{\\"ok\\":true,\\"triggered\\":true,\\"value\\":\\"" + jsonEscapeWeb(webTriggerPayload) + "\\"}";`,
      `  webServer.send(200, "application/json", json);`,
      "}"
    );
  }

  const setup = [
    "  // --- Embedded WebServer Setup ---",
    `  if (MDNS.begin("${mdnsHost}")) {`,
    `    Serial.println("[WEBSERVER] mDNS responder started at http://${mdnsHost}.local");`,
    `  }`,
    `  webServer.on("/", handleRoot);`,
  ];

  if (enableRest) {
    setup.push(`  webServer.on("/api/status", handleApiStatus);`);
  }
  if (enableRest || hasOutgoing) {
    setup.push(`  webServer.on("/api/toggle", handleApiToggle);`);
  }

  setup.push(
    `  webServer.begin();`,
    `  Serial.printf("[WEBSERVER] HTTP server active on port %d\\n", ${port});`
  );

  const loop = [
    "  // Handle incoming HTTP requests",
    ...(profile.isEsp8266 ? ["  MDNS.update();"] : []),
    "  webServer.handleClient();",
    "  if (webTriggerPending) {",
    "    webTriggerPending = false;",
    '    Serial.printf("[WEBSERVER] Web trigger fired -> %s\\n", webTriggerPayload);',
  ];

  if (graph && hasOutgoing) {
    routeDownstreamSignal(
      graph,
      webServerNode.id,
      { kind: "string", expr: "webTriggerPayload", stringExpr: "webTriggerPayload" },
      "    ",
      loop,
      new Set(),
      "web_trigger"
    );
  }

  loop.push("  }");

  return { headers, globals, setup, loop };
}
