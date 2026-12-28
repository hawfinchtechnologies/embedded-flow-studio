#!/usr/bin/env python3
"""Strict C++17 (-Wall -Wextra -Werror) multi-board codegen compile verifier.

Generates real sketches via src/services/codegen.ts for esp32, esp32s3, esp32c3,
esp32c6, and esp8266 (full multi-node flows + curated templates) and compiles
each against chip-accurate Arduino-ESP32 / ESP8266 Core 3.x mock headers.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

from esp_cpp_mock_headers import write_mock_headers  # noqa: E402
from esp8266_cpp_mock_headers import write_esp8266_mock_headers  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent

TARGET_MACRO: dict[str, str] = {
    "esp32": "CONFIG_IDF_TARGET_ESP32",
    "esp32s3": "CONFIG_IDF_TARGET_ESP32S3",
    "esp32c3": "CONFIG_IDF_TARGET_ESP32C3",
    "esp32c6": "CONFIG_IDF_TARGET_ESP32C6",
    "esp8266": "ESP8266",
}


def find_cpp_compiler() -> list[str] | None:
    for binary in ("clang++", "g++", "c++"):
        path = shutil.which(binary)
        if path:
            return [path]
    probe = subprocess.run(
        [sys.executable, "-m", "ziglang", "c++", "--version"],
        capture_output=True,
        text=True,
        check=False,
    )
    if probe.returncode == 0:
        return [sys.executable, "-m", "ziglang", "c++"]
    return None


def compile_sketch_strict(
    compiler: list[str],
    include_dir: Path,
    target_id: str,
    source_code: str,
    out_dir: Path,
    name: str,
    extra_files: dict[str, str] | None = None,
) -> tuple[bool, str]:
    sketch_dir = out_dir / name
    sketch_dir.mkdir(parents=True, exist_ok=True)
    if extra_files:
        for rel_name, content in extra_files.items():
            if not rel_name.endswith(".ino"):
                (sketch_dir / rel_name).write_text(content, encoding="utf-8")
    cpp_path = sketch_dir / f"{name}.cpp"
    cpp_path.write_text(source_code, encoding="utf-8")
    obj_path = sketch_dir / f"{name}.o"
    macro = TARGET_MACRO[target_id]
    extra_defs = [] if target_id == "esp8266" else ["-DESP_ARDUINO_VERSION_MAJOR=3"]
    cmd = [
        *compiler,
        "-std=c++17",
        "-c",
        "-Wall",
        "-Wextra",
        "-Werror",
        *extra_defs,
        f"-D{macro}=1",
        f"-I{sketch_dir}",
        f"-I{include_dir}",
        str(cpp_path),
        "-o",
        str(obj_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    return res.returncode == 0, (res.stderr or res.stdout).strip()


def emit_sketches(repo_root: Path, work_dir: Path, layout: str = "modular") -> list[tuple[str, str, str, dict[str, str]]]:
    esbuild = repo_root / "node_modules" / ".bin" / "esbuild"
    bundle_js = work_dir / "codegen_bundle.mjs"
    entry_ts = work_dir / "entry.ts"
    entry_ts.write_text(
        f'export {{ generateFirmware, TARGET_PROFILES }} from "{(repo_root / "src/services/codegen.ts").as_posix()}";\n'
        f'export {{ ESP_FAMILY_TEMPLATES }} from "{(repo_root / "src/components/templates/espFamilyTemplates.ts").as_posix()}";\n'
        f'export {{ ESP8266_TEMPLATES }} from "{(repo_root / "src/components/templates/esp8266Templates.ts").as_posix()}";\n',
        encoding="utf-8",
    )
    subprocess.run(
        [str(esbuild), str(entry_ts), "--bundle", "--format=esm", "--platform=node", f"--outfile={bundle_js}"],
        check=True,
        capture_output=True,
        text=True,
    )
    runner_mjs = work_dir / f"emit_{layout}.mjs"
    runner_mjs.write_text(
        f"""
import fs from "node:fs";
import path from "node:path";
import {{ generateFirmware, TARGET_PROFILES, ESP_FAMILY_TEMPLATES, ESP8266_TEMPLATES }} from "{bundle_js.as_posix()}";
const outDir = process.argv[2];
const layout = process.argv[3] || "modular";
function saveGenerated(targetId, name, graph) {{
  const res = generateFirmware(graph, {{ obfuscateSecrets: true, layout }});
  const dir = path.join(outDir, layout, name);
  fs.mkdirSync(dir, {{ recursive: true }});
  const written = [];
  for (const f of res.files) {{
    fs.writeFileSync(path.join(dir, f.path), f.content, "utf8");
    written.push(f.path);
  }}
  manifest.push(`${{targetId}}|${{name}}|${{written.join(",")}}`);
}}
const ca = "-----BEGIN CERTIFICATE-----\\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\\n-----END CERTIFICATE-----";
const clientKey = "-----BEGIN PRIVATE KEY-----\\nMIIEvQIBADANBgkqhkiG9w0BAQEFAAOCAQ8A\\n-----END PRIVATE KEY-----";
const manifest = [];
for (const targetId of ["esp32", "esp32s3", "esp32c3", "esp32c6"]) {{
  const p = TARGET_PROFILES[targetId];
  const graph = {{
    targetId,
    nodes: [
      {{ id: "w1", type: "wifi", data: {{ ssid: "Net", password: "Secret" }} }},
      {{ id: "in1", type: "gpio_in", data: {{ pull: "up" }} }},
      {{ id: "deb1", type: "debounce", data: {{ debounceMs: 50 }} }},
      {{ id: "out1", type: "gpio_out", data: {{}} }},
      {{ id: "adc1", type: "adc_in", data: {{ attenuation: "11db", voltageRef: 3.3, samplesAvg: 8 }} }},
      {{ id: "tmr1", type: "interval_timer", data: {{ intervalMs: 1000, startOnBoot: true }} }},
      {{ id: "flt1", type: "signal_filter", data: {{ filterType: "ema", alpha: 0.25 }} }},
      {{ id: "map1", type: "math_map", data: {{ inMin: 0, inMax: 3.3, outMin: 0, outMax: 255, clamp: true }} }},
      {{ id: "thr1", type: "threshold", data: {{ operator: ">", threshold: 100 }} }},
      {{ id: "fmt1", type: "string_format", data: {{ inputCount: 1, template: '{{"v":{{{{slot_0}}}}}}', precision: 2 }} }},
      {{ id: "rl1", type: "rate_limiter", data: {{ mode: "rate", minIntervalMs: 500 }} }},
      {{ id: "pwm1", type: "pwm_out", data: {{ frequency: 5000, resolution: 8 }} }},
      {{ id: "i2c1", type: "i2c_sensor", data: {{ sensorType: "bmp280", i2cAddr: 0x76 }} }},
      {{ id: "oled1", type: "oled_display", data: {{ displayTitle: "Hub", i2cAddr: 0x3c }} }},
      {{ id: "uart1", type: "uart_node", data: {{ baudRate: 115200 }} }},
      {{ id: "ble1", type: "ble_notify", data: {{ serviceUuid: "181A", charUuid: "2A6E" }} }},
      {{ id: "gate1", type: "logic_gate", data: {{ gateType: "AND", inputCount: 2 }} }},
      {{ id: "lat1", type: "latch", data: {{ initialState: false }} }},
      {{ id: "cnt1", type: "counter", data: {{ maxCount: 100, stepValue: 1 }} }},
      {{ id: "mb1", type: "modbus_rtu", data: {{ slaveId: 1, functionCode: 3, registerAddr: 10, registerCount: 1 }} }},
      {{ id: "lora1", type: "lora_p2p", data: {{ frequencyMhz: 915, spreadingFactor: 7 }} }},
      {{ id: "ota1", type: "ota_update", data: {{ otaMode: "arduino_ota", otaPort: 3232, otaPassword: "Pass" }} }},
      {{ id: "tls1", type: "mqtt_tls", data: {{ broker: "iot.example.com", tlsPort: 8883, topic: "t", caCert: ca }} }},
      {{ id: "sd1", type: "spi_device", data: {{ sdFileName: "/log.txt" }} }},
      {{ id: "rtos1", type: "rtos_task", data: {{ coreId: 1, taskName: "Worker", stackSize: 4096, priority: 2 }} }},
      {{ id: "mbtcp1", type: "modbus_tcp", data: {{ modbusTcpMode: "client", serverIp: "192.168.1.50" }} }},
      {{ id: "web1", type: "web_server", data: {{ webPort: 80, enableRestApi: true }} }},
      {{ id: "en1", type: "esp_now", data: {{ peerMac: "FF:FF:FF:FF:FF:FF", channel: 1 }} }},
      {{ id: "pub1", type: "mqtt_pub", data: {{ broker: "broker.emqx.io", port: 1883 }} }},
      {{ id: "sub1", type: "mqtt_sub", data: {{ broker: "broker.emqx.io", port: 1883 }} }},
      {{ id: "je1", type: "json_extract", data: {{ jsonKey: "cmd" }} }},
      {{ id: "cc1", type: "custom_code", data: {{ returnType: "float", codeSnippet: "return in_val;" }} }},
      {{ id: "ps1", type: "proc_stats", data: {{ intervalMs: 2000 }} }},
      {{ id: "slp1", type: "deep_sleep", data: {{ sleepMode: "deep", sleepSeconds: 60, wakePin: p.defaultPins.deepSleepWake ?? 3 }} }},
    ],
    edges: [
      {{ id: "e1", source: "in1", target: "deb1" }},
      {{ id: "e2", source: "deb1", target: "out1" }},
      {{ id: "e3", source: "tmr1", target: "adc1" }},
      {{ id: "e4", source: "adc1", sourceHandle: "voltage", target: "flt1" }},
      {{ id: "e5", source: "flt1", target: "map1" }},
      {{ id: "e6", source: "map1", target: "pwm1" }},
      {{ id: "e7", source: "flt1", target: "rl1" }},
      {{ id: "e8", source: "rl1", target: "fmt1", targetHandle: "slot_0" }},
      {{ id: "e9", source: "fmt1", target: "pub1" }},
      {{ id: "e10", source: "sub1", target: "je1" }},
      {{ id: "e11", source: "je1", target: "cc1" }},
      {{ id: "e12", source: "rtos1", sourceHandle: "tick", target: "mb1", targetHandle: "trigger" }},
    ],
  }};
  const name = `${{targetId}}_full_35nodes`;
  saveGenerated(targetId, name, graph);
}}
for (const tpl of [...ESP_FAMILY_TEMPLATES, ...ESP8266_TEMPLATES]) {{
  const name = `tpl_${{tpl.id}}`;
  saveGenerated(tpl.targetId, name, tpl.graph);
}}
const esp8266Graph = {{
  targetId: "esp8266",
  nodes: [
    {{ id: "w1", type: "wifi", data: {{ ssid: "Net", password: "Secret" }} }},
    {{ id: "in1", type: "gpio_in", data: {{ pin: 4, pull: "up" }} }},
    {{ id: "in16", type: "gpio_in", data: {{ pin: 16, pull: "down" }} }},
    {{ id: "deb1", type: "debounce", data: {{ debounceMs: 50 }} }},
    {{ id: "out1", type: "gpio_out", data: {{ pin: 2 }} }},
    {{ id: "adc1", type: "adc_in", data: {{ adcPin: 17, voltageRef: 3.3, samplesAvg: 8 }} }},
    {{ id: "tmr1", type: "interval_timer", data: {{ intervalMs: 1000, startOnBoot: true }} }},
    {{ id: "flt1", type: "signal_filter", data: {{ filterType: "ema", alpha: 0.25 }} }},
    {{ id: "map1", type: "math_map", data: {{ inMin: 0, inMax: 3.3, outMin: 0, outMax: 1023, clamp: true }} }},
    {{ id: "thr1", type: "threshold", data: {{ operator: ">", threshold: 500 }} }},
    {{ id: "fmt1", type: "string_format", data: {{ inputCount: 1, template: '{{"v":{{{{slot_0}}}}}}', precision: 2 }} }},
    {{ id: "rl1", type: "rate_limiter", data: {{ mode: "rate", minIntervalMs: 500 }} }},
    {{ id: "pwm1", type: "pwm_out", data: {{ pin: 14, frequency: 1000, resolution: 10 }} }},
    {{ id: "i2c1", type: "i2c_sensor", data: {{ sensorType: "bmp280", i2cSda: 4, i2cScl: 5, i2cAddr: 0x76 }} }},
    {{ id: "oled1", type: "oled_display", data: {{ displayTitle: "Hub", i2cSda: 4, i2cScl: 5, i2cAddr: 0x3c }} }},
    {{ id: "uart1", type: "uart_node", data: {{ rxPin: 12, txPin: 13, baudRate: 9600 }} }},
    {{ id: "gate1", type: "logic_gate", data: {{ gateType: "AND", inputCount: 2 }} }},
    {{ id: "lat1", type: "latch", data: {{ initialState: false }} }},
    {{ id: "cnt1", type: "counter", data: {{ maxCount: 100, stepValue: 1 }} }},
    {{ id: "mb1", type: "modbus_rtu", data: {{ slaveId: 1, functionCode: 3, registerAddr: 10, registerCount: 1, rxPin: 12, txPin: 13, dePin: 4 }} }},
    {{ id: "lora1", type: "lora_p2p", data: {{ frequencyMhz: 868, spreadingFactor: 7, spiCsPin: 15, resetPin: 5, irqPin: 4 }} }},
    {{ id: "ota1", type: "ota_update", data: {{ otaMode: "arduino_ota", otaPort: 8266, otaPassword: "Pass" }} }},
    {{ id: "ota2", type: "ota_update", data: {{ otaMode: "http_ota", httpEndpoint: "https://ota.example.com/fw.bin", caCert: ca, otaPassword: "Pass" }} }},
    {{ id: "tls1", type: "mqtt_tls", data: {{ broker: "iot.example.com", tlsPort: 8883, topic: "t", caCert: ca, clientCert: ca, clientKey }} }},
    {{ id: "sd1", type: "spi_device", data: {{ spiCsPin: 15, sdFileName: "/log.txt" }} }},
    {{ id: "mbtcp1", type: "modbus_tcp", data: {{ modbusTcpMode: "server", tcpPort: 502, unitId: 1 }} }},
    {{ id: "mbtcp2", type: "modbus_tcp", data: {{ modbusTcpMode: "client", serverIp: "192.168.1.50", tcpPort: 502, unitId: 1 }} }},
    {{ id: "web1", type: "web_server", data: {{ webPort: 80, enableRestApi: true }} }},
    {{ id: "en1", type: "esp_now", data: {{ peerMac: "FF:FF:FF:FF:FF:FF", channel: 1 }} }},
    {{ id: "pub1", type: "mqtt_pub", data: {{ broker: "broker.emqx.io", port: 1883 }} }},
    {{ id: "sub1", type: "mqtt_sub", data: {{ broker: "broker.emqx.io", port: 1883 }} }},
    {{ id: "je1", type: "json_extract", data: {{ jsonKey: "cmd" }} }},
    {{ id: "cc1", type: "custom_code", data: {{ returnType: "float", codeSnippet: "return in_val;" }} }},
    {{ id: "ps1", type: "proc_stats", data: {{ intervalMs: 2000 }} }},
    {{ id: "slp1", type: "deep_sleep", data: {{ sleepMode: "deep", sleepSeconds: 60 }} }},
    {{ id: "slp2", type: "deep_sleep", data: {{ sleepMode: "light", sleepSeconds: 10 }} }},
  ],
  edges: [
    {{ id: "e1", source: "in1", target: "deb1" }},
    {{ id: "e2", source: "deb1", target: "out1" }},
    {{ id: "e3", source: "tmr1", target: "adc1" }},
    {{ id: "e4", source: "adc1", sourceHandle: "voltage", target: "flt1" }},
    {{ id: "e5", source: "flt1", target: "map1" }},
    {{ id: "e6", source: "map1", target: "pwm1" }},
    {{ id: "e7", source: "flt1", target: "rl1" }},
    {{ id: "e8", source: "rl1", target: "fmt1", targetHandle: "slot_0" }},
    {{ id: "e9", source: "fmt1", target: "pub1" }},
    {{ id: "e10", source: "sub1", target: "je1" }},
    {{ id: "e11", source: "je1", target: "cc1" }},
  ],
}};
saveGenerated("esp8266", "esp8266_full_33nodes", esp8266Graph);
for (const targetId of ["esp32", "esp32s3", "esp32c3", "esp32c6", "esp8266"]) {{
  const pinsByTarget = {{
    esp32: {{ in: [4, 5, 13], out: [2, 16, 17], pwm: 18 }},
    esp32s3: {{ in: [4, 5, 6], out: [7, 8, 9], pwm: 10 }},
    esp32c3: {{ in: [2, 3, 4], out: [5, 6, 7], pwm: 10 }},
    esp32c6: {{ in: [2, 3, 4], out: [5, 6, 7], pwm: 10 }},
    esp8266: {{ in: [4, 5, 12], out: [2, 13, 15], pwm: 14 }},
  }}[targetId];
  const issue14Graph = {{
    targetId,
    nodes: [
      {{ id: "w1", type: "wifi", data: {{ ssid: "Net", password: "Secret" }} }},
      {{ id: "di1", type: "gpio_in", data: {{ label: 'Door "1" %s\\\\', pin: pinsByTarget.in[0], pull: "up" }} }},
      {{ id: "di2", type: "gpio_in", data: {{ label: "Limit 2", pin: pinsByTarget.in[1], pull: "up" }} }},
      {{ id: "di3", type: "gpio_in", data: {{ label: "Button 3", pin: pinsByTarget.in[2], pull: "up" }} }},
      {{ id: "deb3", type: "debounce", data: {{ debounceMs: 50 }} }},
      {{ id: "pub1", type: "mqtt_pub", data: {{ broker: "broker.emqx.io", port: 1883, topic: `${{targetId}}/gpio_status` }} }},
      {{ id: "tls1", type: "mqtt_tls", data: {{ broker: "iot.example.com", tlsPort: 8883, topic: `${{targetId}}/tls_status`, caCert: ca }} }},
      {{ id: "sub1", type: "mqtt_sub", data: {{ broker: "broker.emqx.io", port: 1883, topic: `${{targetId}}/relays` }} }},
      {{ id: "do1", type: "gpio_out", data: {{ label: "Relay 1", pin: pinsByTarget.out[0] }} }},
      {{ id: "do2", type: "gpio_out", data: {{ label: "Relay 2", pin: pinsByTarget.out[1] }} }},
      {{ id: "do3", type: "gpio_out", data: {{ label: "Relay 3", pin: pinsByTarget.out[2] }} }},
      {{ id: "pwm1", type: "pwm_out", data: {{ pin: pinsByTarget.pwm, frequency: 1000, resolution: 8 }} }},
      {{ id: "je1", type: "json_extract", data: {{ jsonKey: "cmd" }} }},
    ],
    edges: [
      {{ id: "b1", source: "di1", target: "pub1" }},
      {{ id: "b2", source: "di2", target: "pub1" }},
      {{ id: "b3", source: "di3", target: "deb3" }},
      {{ id: "b4", source: "deb3", target: "pub1" }},
      {{ id: "t1", source: "di1", target: "tls1" }},
      {{ id: "t2", source: "di2", target: "tls1" }},
      {{ id: "c1", source: "sub1", target: "do1" }},
      {{ id: "c2", source: "sub1", target: "do2" }},
      {{ id: "c3", source: "sub1", target: "do3" }},
      {{ id: "c4", source: "sub1", target: "pwm1" }},
      {{ id: "c5", source: "sub1", target: "je1" }},
    ],
  }};
  const name = `${{targetId}}_issue14_multi_gpio_mqtt`;
  saveGenerated(targetId, name, issue14Graph);
  const issue24Graph = {{
    targetId,
    nodes: [
      {{ id: "w1", type: "wifi", data: {{ ssid: "Net", password: "Secret" }} }},
      {{ id: "di1", type: "gpio_in", data: {{ label: "Sensor 1", pin: pinsByTarget.in[0], pull: "up" }} }},
      {{ id: "di2", type: "gpio_in", data: {{ label: "Sensor 2", pin: pinsByTarget.in[1], pull: "up" }} }},
      {{ id: "di3", type: "gpio_in", data: {{ label: "Sensor 3", pin: pinsByTarget.in[2], pull: "up" }} }},
      {{ id: "deb3", type: "debounce", data: {{ debounceMs: 40 }} }},
      {{ id: "mbsrv", type: "modbus_tcp", data: {{ modbusTcpMode: "server", tcpPort: 502, unitId: 1, startAddress: 100, regCount: 2 }} }},
      {{ id: "mbc06", type: "modbus_tcp", data: {{ modbusTcpMode: "client", serverIp: "192.168.1.50", tcpPort: 502, unitId: 2, modbusFunction: 6, startAddress: 10, regCount: 2 }} }},
      {{ id: "mbc16", type: "modbus_tcp", data: {{ modbusTcpMode: "client", serverIp: "192.168.1.51", tcpPort: 502, unitId: 3, modbusFunction: 16, startAddress: 20, regCount: 3 }} }},
      {{ id: "mbrtu", type: "modbus_rtu", data: {{ slaveId: 1, functionCode: 6, registerAddr: 40001, registerCount: 2 }} }},
      {{ id: "mbrtu3", type: "modbus_rtu", data: {{ slaveId: 2, functionCode: 3, registerAddr: 100, registerCount: 2 }} }},
    ],
    edges: [
      {{ id: "s1", source: "di1", target: "mbsrv", targetHandle: "writeVal" }},
      {{ id: "s2", source: "di2", target: "mbsrv", targetHandle: "writeVal" }},
      {{ id: "s3", source: "di3", target: "deb3" }},
      {{ id: "s4", source: "deb3", target: "mbsrv", targetHandle: "writeVal_2" }},
      {{ id: "c1", source: "di1", target: "mbc06", targetHandle: "writeVal" }},
      {{ id: "c2", source: "di2", target: "mbc06", targetHandle: "writeVal_1" }},
      {{ id: "m1", source: "di1", target: "mbc16", targetHandle: "writeVal" }},
      {{ id: "m2", source: "di2", target: "mbc16", targetHandle: "writeVal_1" }},
      {{ id: "m3", source: "deb3", target: "mbc16", targetHandle: "writeVal_2" }},
      {{ id: "r1", source: "di1", target: "mbrtu", targetHandle: "write_val" }},
      {{ id: "r2", source: "di2", target: "mbrtu", targetHandle: "write_val" }},
      {{ id: "r3", source: "di1", target: "mbrtu3", targetHandle: "write_val" }},
      {{ id: "r4", source: "di2", target: "mbrtu3", targetHandle: "write_val" }},
    ],
  }};
  const name24 = `${{targetId}}_issue24_modbus_multi_input`;
  saveGenerated(targetId, name24, issue24Graph);
}}
const wifiNode = {{ id: "w1", type: "wifi", data: {{ ssid: "Net", password: "Secret" }} }};
const mqttPubNode = {{ id: "p1", type: "mqtt_pub", data: {{ broker: "broker.emqx.io", port: 1883, topic: "edge/status" }} }};
const issue31Cases = [
  ["esp32s3", "esp32s3_issue31_wifi_mqtt", [wifiNode, mqttPubNode]],
  ["esp32s3", "esp32s3_issue31_wifi_only", [wifiNode]],
  ["esp32s3", "esp32s3_issue31_no_wifi_mqtt", [mqttPubNode]],
  ["esp32c3", "esp32c3_issue31_wifi_mqtt", [wifiNode, mqttPubNode]],
  ["esp32c6", "esp32c6_issue31_wifi_mqtt", [wifiNode, mqttPubNode]],
  ["esp32", "esp32_issue31_wifi_mqtt", [wifiNode, mqttPubNode]],
  ["esp8266", "esp8266_issue31_wifi_mqtt", [wifiNode, mqttPubNode]],
];
for (const [targetId, name, nodes] of issue31Cases) {{
  saveGenerated(targetId, name, {{ targetId, nodes, edges: [] }});
}}
console.log(manifest.join("\\n"));
""",
        encoding="utf-8",
    )
    res = subprocess.run(["node", str(runner_mjs), str(work_dir), layout], capture_output=True, text=True, check=False)
    if res.returncode != 0:
        raise RuntimeError(f"Sketch emitter failed:\n{res.stderr}\n{res.stdout}")
    out: list[tuple[str, str, str, dict[str, str]]] = []
    for line in res.stdout.strip().splitlines():
        target_id, name, file_csv = line.split("|", 2)
        sketch_dir = work_dir / layout / name
        files = {fname: (sketch_dir / fname).read_text(encoding="utf-8") for fname in file_csv.split(",") if fname}
        entry = files["embedded_flow_studio.ino"]
        out.append((target_id, name, entry, files))
    return out


def main() -> int:
    compiler = find_cpp_compiler()
    if not compiler:
        print("ERROR: No C++ compiler found (clang++, g++, c++, or python3 -m ziglang c++).", file=sys.stderr)
        return 1

    base_tmp = os.environ.get("KIROCREW_SCRATCH")
    with tempfile.TemporaryDirectory(dir=base_tmp if base_tmp and os.path.isdir(base_tmp) else None) as tmp:
        work_dir = Path(tmp)
        include_dir = work_dir / "mock_include"
        esp8266_include_dir = work_dir / "esp8266_mock_include"
        write_mock_headers(include_dir)
        write_esp8266_mock_headers(esp8266_include_dir)
        total = 0
        failures = 0
        for layout in ("modular", "single"):
            sketches = emit_sketches(REPO_ROOT, work_dir, layout=layout)
            for target_id, name, code, extra_files in sketches:
                total += 1
                inc = esp8266_include_dir if target_id == "esp8266" else include_dir
                ok, err = compile_sketch_strict(
                    compiler, inc, target_id, code, work_dir / f"build_{layout}", name, extra_files=extra_files
                )
                status = "PASS" if ok else "FAIL"
                print(f"  [{status}] [{layout}] {name} ({target_id}, -std=c++17 -Wall -Wextra -Werror)")
                if not ok:
                    failures += 1
                    print(err, file=sys.stderr)
        if failures:
            print(f"\nFAIL: {failures}/{total} sketch(es) failed strict C++ compile.", file=sys.stderr)
            return 1
        print(f"PASS: All {total} multi-ESP sketches (modular + single) compiled strictly with 0 warnings/errors.")
        return 0


if __name__ == "__main__":
    sys.exit(main())
