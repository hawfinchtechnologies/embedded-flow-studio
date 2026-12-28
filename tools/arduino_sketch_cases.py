#!/usr/bin/env python3
"""Exports real Embedded Flow Studio sketches via esbuild + node for arduino-cli CI.

Produces deterministic sketch folders (<out>/<name>/<name>.ino) and a manifest.json
across three tiers: core (templates + full integration + regressions), single (per-block
smoke tests), and pairwise (multi-block combination matrix for nightly/manual runs).
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

NODE_EMITTER_SCRIPT = r"""
import fs from "node:fs";
import path from "node:path";
import {
  generateFirmware,
  TARGET_PROFILES,
  CURATED_TEMPLATES,
} from "./codegen_bundle.mjs";

const outDir = process.argv[2];
const targetsFilter = new Set(JSON.parse(process.argv[3]));
const tiersFilter = new Set(JSON.parse(process.argv[4]));
const layoutMode = process.argv[5] || "modular";

const CA = "-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END CERTIFICATE-----";
const KEY = "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END PRIVATE KEY-----";

const ALL_BLOCK_SPECS = [
  { id: "w1", type: "wifi", data: { ssid: "Net", password: "Secret" } },
  { id: "in1", type: "gpio_in", data: { pull: "up" } },
  { id: "deb1", type: "debounce", data: { debounceMs: 50 } },
  { id: "out1", type: "gpio_out", data: {} },
  { id: "adc1", type: "adc_in", data: { attenuation: "11db", voltageRef: 3.3, samplesAvg: 8 } },
  { id: "tmr1", type: "interval_timer", data: { intervalMs: 1000, startOnBoot: true } },
  { id: "flt1", type: "signal_filter", data: { filterType: "ema", alpha: 0.25 } },
  { id: "map1", type: "math_map", data: { inMin: 0, inMax: 3.3, outMin: 0, outMax: 255, clamp: true } },
  { id: "thr1", type: "threshold", data: { operator: ">", threshold: 100 } },
  { id: "fmt1", type: "string_format", data: { inputCount: 1, template: '{"v":{{slot_0}}}', precision: 2 } },
  { id: "rl1", type: "rate_limiter", data: { mode: "rate", minIntervalMs: 500 } },
  { id: "pwm1", type: "pwm_out", data: { frequency: 1000, resolution: 8 } },
  { id: "i2c1", type: "i2c_sensor", data: { sensorType: "bmp280", i2cAddr: 0x76 } },
  { id: "oled1", type: "oled_display", data: { displayTitle: "Hub", i2cAddr: 0x3c } },
  { id: "uart1", type: "uart_node", data: { baudRate: 9600 } },
  { id: "ble1", type: "ble_notify", data: { serviceUuid: "181A", charUuid: "2A6E" } },
  { id: "gate1", type: "logic_gate", data: { gateType: "AND", inputCount: 2 } },
  { id: "lat1", type: "latch", data: { initialState: false } },
  { id: "cnt1", type: "counter", data: { maxCount: 100, stepValue: 1 } },
  { id: "mb1", type: "modbus_rtu", data: { slaveId: 1, functionCode: 3, registerAddr: 10, registerCount: 1 } },
  { id: "lora1", type: "lora_p2p", data: { frequencyMhz: 915, spreadingFactor: 7 } },
  { id: "ota1", type: "ota_update", data: { otaMode: "arduino_ota", otaPort: 3232, otaPassword: "Pass" } },
  { id: "tls1", type: "mqtt_tls", data: { broker: "iot.example.com", tlsPort: 8883, topic: "t", caCert: CA, clientCert: CA, clientKey: KEY } },
  { id: "sd1", type: "spi_device", data: { sdFileName: "/log.txt" } },
  { id: "rtos1", type: "rtos_task", data: { coreId: 0, taskName: "Worker", stackSize: 4096, priority: 2 } },
  { id: "mbtcp1", type: "modbus_tcp", data: { modbusTcpMode: "client", serverIp: "192.168.1.50", tcpPort: 502, unitId: 1 } },
  { id: "web1", type: "web_server", data: { webPort: 80, enableRestApi: true } },
  { id: "en1", type: "esp_now", data: { peerMac: "FF:FF:FF:FF:FF:FF", channel: 1 } },
  { id: "pub1", type: "mqtt_pub", data: { broker: "broker.emqx.io", port: 1883, topic: "efs/out" } },
  { id: "sub1", type: "mqtt_sub", data: { broker: "broker.emqx.io", port: 1883, topic: "efs/in" } },
  { id: "je1", type: "json_extract", data: { jsonKey: "cmd" } },
  { id: "cc1", type: "custom_code", data: { returnType: "float", codeSnippet: "return in_val;" } },
  { id: "ps1", type: "proc_stats", data: { intervalMs: 2000 } },
  { id: "slp1", type: "deep_sleep", data: { sleepMode: "deep", sleepSeconds: 60 } },
];

const PAIRWISE_COMBOS = [
  ["gpio_in_pwm_out", ["gpio_in", "debounce", "pwm_out"], [{ source: "in1", target: "deb1" }, { source: "deb1", target: "pwm1" }]],
  ["adc_filter_latch", ["interval_timer", "adc_in", "signal_filter", "threshold", "latch", "gpio_out"], [
    { source: "tmr1", target: "adc1" },
    { source: "adc1", sourceHandle: "voltage", target: "flt1" },
    { source: "flt1", target: "thr1" },
    { source: "thr1", target: "lat1" },
    { source: "lat1", target: "out1" },
  ]],
  ["i2c_oled", ["interval_timer", "i2c_sensor", "oled_display"], [
    { source: "tmr1", target: "i2c1" },
    { source: "i2c1", target: "oled1" },
  ]],
  ["uart_logic", ["uart_node", "logic_gate", "counter"], []],
  ["modbus_sd", ["interval_timer", "modbus_rtu", "spi_device"], [{ source: "tmr1", target: "mb1" }, { source: "mb1", target: "sd1" }]],
  ["lora_custom", ["lora_p2p", "json_extract", "custom_code"], [{ source: "lora1", target: "je1" }, { source: "je1", target: "cc1" }]],
  ["wifi_mqtt_ota", ["wifi", "mqtt_pub", "mqtt_sub", "ota_update", "json_extract"], [{ source: "sub1", target: "je1" }]],
  ["wifi_tls_stats", ["wifi", "mqtt_tls", "proc_stats", "rate_limiter", "string_format"], [
    { source: "ps1", target: "rl1" },
    { source: "rl1", target: "fmt1", targetHandle: "slot_0" },
    { source: "fmt1", target: "tls1" },
  ]],
  ["wifi_web_mbtcp", ["wifi", "web_server", "modbus_tcp"], []],
  ["esp_now_sleep", ["esp_now", "deep_sleep", "proc_stats"], []],
  ["ble_i2c", ["interval_timer", "i2c_sensor", "ble_notify"], [{ source: "tmr1", target: "i2c1" }, { source: "i2c1", target: "ble1" }]],
  ["rtos_adc_modbus", ["rtos_task", "adc_in", "modbus_rtu"], [{ source: "rtos1", sourceHandle: "tick", target: "mb1", targetHandle: "trigger" }]],
];

const manifest = [];
const byType = new Map(ALL_BLOCK_SPECS.map((n) => [n.type, n]));

function writeSketch(targetId, name, tier, graph) {
  const sketchDir = path.join(outDir, targetId, name);
  fs.mkdirSync(sketchDir, { recursive: true });
  const inoPath = path.join(sketchDir, `${name}.ino`);
  const generated = generateFirmware(graph, { obfuscateSecrets: true, layout: layoutMode });
  const writtenFiles = [];
  for (const file of generated.files) {
    const destName = file.path.endsWith(".ino") ? `${name}.ino` : file.path;
    fs.writeFileSync(path.join(sketchDir, destName), file.content, "utf8");
    writtenFiles.push(destName);
  }
  const blocks = Array.from(new Set(graph.nodes.map((n) => n.type))).sort();
  manifest.push({
    targetId,
    name,
    tier,
    layout: generated.layout,
    files: writtenFiles,
    blocks,
    sketchDir,
    inoPath,
  });
}

function supportedNodesFor(targetId) {
  const profile = TARGET_PROFILES[targetId];
  const blocked = new Set(profile.unsupportedNodeTypes);
  return ALL_BLOCK_SPECS.filter((n) => !blocked.has(n.type)).map((n) => {
    if (n.type === "deep_sleep" && profile.defaultPins.deepSleepWake !== null) {
      return { ...n, data: { ...n.data, wakePin: profile.defaultPins.deepSleepWake } };
    }
    return n;
  });
}

const WIFI_NET_TYPES = new Set([
  "wifi",
  "mqtt_pub",
  "mqtt_sub",
  "mqtt_tls",
  "web_server",
  "ota_update",
  "esp_now",
  "modbus_tcp",
]);

const WIFI_CLOUD_TYPES = new Set([
  "wifi", "mqtt_pub", "mqtt_sub", "mqtt_tls", "web_server", "ota_update",
  "esp_now", "json_extract", "string_format", "rate_limiter", "proc_stats",
  "deep_sleep", "interval_timer", "gpio_in", "debounce", "gpio_out", "custom_code",
]);

const INDUSTRIAL_BUS_TYPES = new Set([
  "wifi", "modbus_tcp", "modbus_rtu", "lora_p2p", "spi_device", "oled_display",
  "i2c_sensor", "uart_node", "adc_in", "signal_filter", "math_map", "pwm_out",
  "logic_gate", "counter", "rtos_task", "interval_timer", "gpio_in", "debounce", "gpio_out",
]);

function buildIntegrationEdges(nodes) {
  const has = (t) => nodes.some((n) => n.type === t);
  const edges = [];
  let eid = 1;
  const link = (source, target, extra = {}) => {
    if (nodes.some((n) => n.id === source) && nodes.some((n) => n.id === target)) {
      edges.push({ id: `e${eid++}`, source, target, ...extra });
    }
  };
  link("in1", "deb1");
  link("deb1", "out1");
  link("tmr1", "adc1");
  link("adc1", "flt1", { sourceHandle: "voltage" });
  link("flt1", "map1");
  link("map1", "pwm1");
  link("flt1", "rl1");
  link("rl1", "fmt1", { targetHandle: "slot_0" });
  if (has("mqtt_pub")) link("fmt1", "pub1");
  if (has("mqtt_sub")) link("sub1", "je1");
  link("je1", "cc1");
  if (has("rtos_task")) link("rtos1", "mb1", { sourceHandle: "tick", targetHandle: "trigger" });
  if (has("i2c_sensor") && has("ble_notify")) link("i2c1", "ble1");
  return edges;
}

if (tiersFilter.has("core")) {
  for (const tpl of CURATED_TEMPLATES) {
    const tid = tpl.targetId === "stm32" ? "stm32f401" : tpl.targetId;
    if (!targetsFilter.has(tid)) continue;
    writeSketch(tid, `tpl_${tpl.id}`, "core", { ...tpl.graph, targetId: tid });
  }
  for (const targetId of targetsFilter) {
    const nodes = supportedNodesFor(targetId);
    const has = (t) => nodes.some((n) => n.type === t);
    if (has("wifi") && has("ble_notify")) {
      const cloudNodes = nodes.filter((n) => WIFI_CLOUD_TYPES.has(n.type));
      const industrialNodes = nodes.filter((n) => INDUSTRIAL_BUS_TYPES.has(n.type));
      const bleNodes = nodes.filter((n) => !WIFI_NET_TYPES.has(n.type));
      writeSketch(targetId, `${targetId}_full_wifi_cloud`, "core", {
        targetId,
        nodes: cloudNodes,
        edges: buildIntegrationEdges(cloudNodes),
      });
      writeSketch(targetId, `${targetId}_full_industrial_bus`, "core", {
        targetId,
        nodes: industrialNodes,
        edges: buildIntegrationEdges(industrialNodes),
      });
      writeSketch(targetId, `${targetId}_full_ble_sensors`, "core", {
        targetId,
        nodes: bleNodes,
        edges: buildIntegrationEdges(bleNodes),
      });
    } else {
      writeSketch(targetId, `${targetId}_full_supported`, "core", {
        targetId,
        nodes,
        edges: buildIntegrationEdges(nodes),
      });
    }
  }
}

if (tiersFilter.has("single")) {
  for (const targetId of targetsFilter) {
    const nodes = supportedNodesFor(targetId);
    for (const node of nodes) {
      writeSketch(targetId, `${targetId}_single_${node.type}`, "single", {
        targetId,
        nodes: [node],
        edges: [],
      });
    }
  }
}

if (tiersFilter.has("pairwise")) {
  for (const targetId of targetsFilter) {
    const blocked = new Set(TARGET_PROFILES[targetId].unsupportedNodeTypes);
    for (const [comboName, types, rawEdges] of PAIRWISE_COMBOS) {
      if (types.some((t) => blocked.has(t))) continue;
      const nodes = types.map((t) => {
        const base = byType.get(t);
        if (t === "deep_sleep" && TARGET_PROFILES[targetId].defaultPins.deepSleepWake !== null) {
          return { ...base, data: { ...base.data, wakePin: TARGET_PROFILES[targetId].defaultPins.deepSleepWake } };
        }
        return base;
      });
      const edges = rawEdges.map((e, i) => ({ id: `p${i + 1}`, ...e }));
      writeSketch(targetId, `${targetId}_pair_${comboName}`, "pairwise", { targetId, nodes, edges });
    }
  }
}

fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
console.log(JSON.stringify({ count: manifest.length }));
"""


def resolve_tiers(tier: str) -> list[str]:
    valid = ("core", "single", "pairwise")
    if tier == "all":
        return list(valid)
    if tier not in valid:
        raise ValueError(f"Unknown tier '{tier}'. Expected one of: {', '.join(valid)}, all")
    return [tier]


def export_sketches(
    repo_root: Path,
    work_dir: Path,
    target_ids: list[str],
    tiers: list[str],
    layout: str = "modular",
) -> list[dict[str, Any]]:
    if layout not in ("modular", "single"):
        raise ValueError(f"Unknown layout '{layout}'. Expected 'modular' or 'single'.")
    esbuild = repo_root / "node_modules" / ".bin" / "esbuild"
    if not esbuild.is_file():
        raise FileNotFoundError(f"esbuild binary not found at {esbuild}. Run npm ci first.")

    bundle_js = work_dir / "codegen_bundle.mjs"
    entry_ts = work_dir / "entry.ts"
    entry_ts.write_text(
        f'export {{ generateFirmware, TARGET_PROFILES }} from "{(repo_root / "src/services/codegen.ts").as_posix()}";\n'
        f'export {{ CURATED_TEMPLATES }} from "{(repo_root / "src/components/templates/templateData.ts").as_posix()}";\n',
        encoding="utf-8",
    )
    subprocess.run(
        [
            str(esbuild),
            str(entry_ts),
            "--bundle",
            "--format=esm",
            "--platform=node",
            f"--outfile={bundle_js}",
        ],
        check=True,
        capture_output=True,
        text=True,
    )

    emitter_mjs = work_dir / "emit_arduino_cases.mjs"
    emitter_mjs.write_text(NODE_EMITTER_SCRIPT, encoding="utf-8")
    sketches_dir = work_dir / f"sketches_{layout}"
    sketches_dir.mkdir(parents=True, exist_ok=True)
    res = subprocess.run(
        [
            "node",
            str(emitter_mjs),
            str(sketches_dir),
            json.dumps(target_ids),
            json.dumps(tiers),
            layout,
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(f"Sketch emitter failed:\n{res.stderr}\n{res.stdout}")

    manifest_path = sketches_dir / "manifest.json"
    return json.loads(manifest_path.read_text(encoding="utf-8"))
