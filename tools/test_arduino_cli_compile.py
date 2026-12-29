#!/usr/bin/env python3
"""Offline unit tests for arduino-cli CI target registry, export manifest, and runner."""
from __future__ import annotations

import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_TOOLS_DIR = str(Path(__file__).resolve().parent)
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

import arduino_cli_targets as targets  # noqa: E402
import arduino_sketch_cases as cases  # noqa: E402
import verify_arduino_cli_compile as runner  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent
STD_HEADERS = frozenset({
    "Arduino.h", "Wire.h", "SPI.h", "SD.h", "FS.h", "time.h",
    "WiFi.h", "WiFiClient.h", "WiFiClientSecure.h", "WiFiServer.h",
    "WebServer.h", "ESPmDNS.h", "ArduinoOTA.h", "HTTPUpdate.h",
    "HardwareSerial.h", "esp_now.h", "esp_wifi.h", "esp_sleep.h",
    "freertos/FreeRTOS.h", "freertos/task.h", "freertos/timers.h",
    "BLEDevice.h", "BLEServer.h", "BLEUtils.h", "BLE2902.h",
    "ESP8266WiFi.h", "ESP8266WebServer.h", "ESP8266mDNS.h",
    "ESP8266httpUpdate.h", "WiFiClientSecureBearSSL.h",
    "SoftwareSerial.h", "espnow.h", "user_interface.h",
})


class TestArduinoCliTargets(unittest.TestCase):
    def test_fqbn_core_and_url_parity_with_rust_flasher(self) -> None:
        rust_src = (REPO_ROOT / "src-tauri/src/flasher/fqbn.rs").read_text(encoding="utf-8")
        for tid, spec in targets.TARGET_SPECS.items():
            self.assertIn(f'"{tid}"', rust_src, f"Target {tid} missing in fqbn.rs")
            self.assertIn(spec.compile_fqbn, rust_src, f"FQBN {spec.compile_fqbn} missing in fqbn.rs")
            self.assertIn(spec.core_id, rust_src, f"Core ID {spec.core_id} missing in fqbn.rs")
            self.assertIn(
                spec.package_index_url,
                rust_src,
                f"Package URL {spec.package_index_url} missing in fqbn.rs",
            )

    def test_all_codegen_external_headers_are_mapped(self) -> None:
        include_re = re.compile(r"#include\s*<([^>]+)>")
        codegen_dir = REPO_ROOT / "src/services/codegen"
        found: set[str] = set()
        for ts_file in codegen_dir.glob("*.ts"):
            text = ts_file.read_text(encoding="utf-8")
            for header in include_re.findall(text):
                found.add(header)
        external = found - STD_HEADERS
        self.assertTrue(external, "Expected to find external Arduino headers in codegen")
        for hdr in sorted(external):
            self.assertIn(
                hdr,
                targets.EXTERNAL_HEADER_TO_LIB,
                f"External header <{hdr}> is not mapped in EXTERNAL_HEADER_TO_LIB",
            )

    def test_resolve_families_targets_and_arduino_json_pin(self) -> None:
        self.assertEqual(targets.resolve_families("all"), ["esp32", "esp8266", "rp2040", "stm32"])
        self.assertEqual(
            [t.target_id for t in targets.resolve_targets("esp32")],
            ["esp32", "esp32s3", "esp32c3", "esp32c6"],
        )
        self.assertIn("ArduinoJson@6.21.5", targets.required_libs_for_family("esp32"))
        self.assertNotIn("PubSubClient", targets.required_libs_for_family("rp2040"))
        self.assertNotIn("PubSubClient", targets.required_libs_for_family("stm32"))
        self.assertIn("SD", targets.required_libs_for_family("stm32"))
        with self.assertRaises(ValueError):
            targets.resolve_families("avr")
        with self.assertRaises(ValueError):
            targets.resolve_targets("all", "unknown_mcu")

    def test_command_builders_return_argv_lists(self) -> None:
        core = targets.CORE_SPECS["esp32"]
        idx_cmd = targets.build_core_index_cmd("arduino-cli", core)
        inst_cmd = targets.build_core_install_cmd("arduino-cli", core)
        lib_cmd = targets.build_lib_install_cmd("arduino-cli", ["PubSubClient", "ArduinoJson@6.21.5"])
        comp_cmd = targets.build_compile_cmd(
            "arduino-cli",
            targets.TARGET_SPECS["esp32s3"],
            Path("/tmp/sketch"),
            Path("/tmp/build"),
        )
        self.assertIsInstance(idx_cmd, list)
        self.assertIn("esp32:esp32@3.3.13", inst_cmd)
        self.assertEqual(lib_cmd[:3], ["arduino-cli", "lib", "install"])
        self.assertIn("esp32:esp32:esp32s3:CDCOnBoot=cdc", comp_cmd)

    def test_external_header_lib_parity_with_rust_flasher(self) -> None:
        rust_src = (REPO_ROOT / "src-tauri/src/flasher/mod.rs").read_text(encoding="utf-8")
        pair_re = re.compile(r'\("<([^>]+)>",\s*"([^"]+)"\)')
        flasher_libs = dict(pair_re.findall(rust_src))
        self.assertTrue(flasher_libs, "Expected REQUIRED_LIBRARY_HEADERS entries in flasher/mod.rs")
        for header, pinned_lib in targets.EXTERNAL_HEADER_TO_LIB.items():
            lib_name = pinned_lib.split("@", 1)[0]
            self.assertIn(header, flasher_libs, f"Header <{header}> missing in flasher/mod.rs")
            self.assertEqual(
                flasher_libs[header],
                lib_name,
                f"Library mismatch for <{header}>: CI='{lib_name}' vs flasher='{flasher_libs[header]}'",
            )
        self.assertEqual(targets.EXTERNAL_HEADER_TO_LIB["Adafruit_VL53L0X.h"], "Adafruit_VL53L0X")
        self.assertEqual(flasher_libs["Adafruit_VL53L0X.h"], "Adafruit_VL53L0X")
        self.assertNotIn("Adafruit VL53L0X", targets.EXTERNAL_HEADER_TO_LIB.values())
        self.assertNotIn("Adafruit VL53L0X", flasher_libs.values())


class TestArduinoCliRunner(unittest.TestCase):
    def test_parse_memory_stats_and_markdown_summary(self) -> None:
        sample = (
            "Sketch uses 294120 bytes (22%) of program storage space. Maximum is 1310720 bytes.\n"
            "Global variables use 21456 bytes (6%) of dynamic memory.\n"
        )
        stats = runner.parse_memory_stats(sample)
        self.assertEqual(stats["flash_bytes"], 294120)
        self.assertEqual(stats["flash_pct"], 22)
        self.assertEqual(stats["ram_bytes"], 21456)
        self.assertEqual(stats["ram_pct"], 6)

        md = runner.format_markdown_summary([
            {
                "targetId": "rp2040",
                "tier": "core",
                "name": "tpl_vibration_alarm_latch",
                "status": "PASS",
                "elapsedMs": 1200,
                **stats,
            },
            {
                "targetId": "esp32",
                "tier": "single",
                "name": "esp32_single_lora_p2p",
                "status": "FAIL",
                "elapsedMs": 800,
                "flash_bytes": None,
                "flash_pct": None,
                "ram_bytes": None,
                "ram_pct": None,
                "error": "fatal error: LoRa.h: No such file or directory",
            },
        ])
        self.assertIn("**Failed**: 1", md)
        self.assertIn("294120 B (22%)", md)
        self.assertIn("fatal error: LoRa.h", md)

    def test_compile_one_sketch_mocked_pass_and_fail(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            entry = {
                "name": "demo",
                "tier": "core",
                "blocks": ["gpio_out"],
                "sketchDir": str(Path(tmp) / "demo"),
            }
            Path(entry["sketchDir"]).mkdir(parents=True)
            spec = targets.TARGET_SPECS["rp2040"]
            ok_proc = subprocess.CompletedProcess(
                args=[], returncode=0, stdout="Sketch uses 1000 bytes (1%)\n", stderr=""
            )
            with mock.patch("subprocess.run", return_value=ok_proc):
                row = runner.compile_one_sketch("arduino-cli", spec, entry, Path(tmp) / "build")
            self.assertEqual(row["status"], "PASS")
            self.assertEqual(row["flash_bytes"], 1000)

            bad_proc = subprocess.CompletedProcess(
                args=[], returncode=1, stdout="", stderr="error: undeclared identifier"
            )
            with mock.patch("subprocess.run", return_value=bad_proc):
                row = runner.compile_one_sketch("arduino-cli", spec, entry, Path(tmp) / "build")
            self.assertEqual(row["status"], "FAIL")
            self.assertIn("undeclared identifier", row["error"])

    def test_dry_run_export_manifest_covers_all_7_targets(self) -> None:
        if not (REPO_ROOT / "node_modules/.bin/esbuild").is_file():
            self.skipTest("esbuild not installed")
        base_tmp = os.environ.get("KIROCREW_SCRATCH")
        tmp_dir = base_tmp if base_tmp and os.path.isdir(base_tmp) else None
        with tempfile.TemporaryDirectory(dir=tmp_dir) as tmp:
            manifest = cases.export_sketches(
                REPO_ROOT,
                Path(tmp),
                list(targets.TARGET_SPECS.keys()),
                ["core", "single", "pairwise"],
            )
        seen_targets = {m["targetId"] for m in manifest}
        self.assertEqual(seen_targets, set(targets.TARGET_SPECS.keys()))
        rp_code = [m for m in manifest if m["targetId"] == "rp2040" and m["name"] == "tpl_vibration_alarm_latch"]
        self.assertEqual(len(rp_code), 1)
        self.assertTrue(any(m["tier"] == "pairwise" for m in manifest))

    def test_esp32_family_splits_wifi_and_ble_full_sketches(self) -> None:
        if not (REPO_ROOT / "node_modules/.bin/esbuild").is_file():
            self.skipTest("esbuild not installed")
        base_tmp = os.environ.get("KIROCREW_SCRATCH")
        tmp_dir = base_tmp if base_tmp and os.path.isdir(base_tmp) else None
        with tempfile.TemporaryDirectory(dir=tmp_dir) as tmp:
            manifest = cases.export_sketches(
                REPO_ROOT,
                Path(tmp),
                list(targets.TARGET_SPECS.keys()),
                ["core", "single"],
            )
        wifi_net_blocks = {
            "wifi", "mqtt_pub", "mqtt_sub", "mqtt_tls",
            "web_server", "ota_update", "esp_now", "modbus_tcp",
        }
        for tid in ("esp32", "esp32s3", "esp32c3", "esp32c6"):
            core_by_name = {m["name"]: m for m in manifest if m["targetId"] == tid and m["tier"] == "core"}
            self.assertNotIn(f"{tid}_full_supported", core_by_name)
            self.assertNotIn(f"{tid}_full_wifi_industrial", core_by_name)
            cloud_blocks = set(core_by_name[f"{tid}_full_wifi_cloud"]["blocks"])
            ind_blocks = set(core_by_name[f"{tid}_full_industrial_bus"]["blocks"])
            ble_blocks = set(core_by_name[f"{tid}_full_ble_sensors"]["blocks"])
            self.assertIn("wifi", cloud_blocks)
            self.assertIn("mqtt_tls", cloud_blocks)
            self.assertNotIn("ble_notify", cloud_blocks)
            self.assertIn("modbus_tcp", ind_blocks)
            self.assertIn("lora_p2p", ind_blocks)
            self.assertNotIn("mqtt_tls", ind_blocks)
            self.assertNotIn("ble_notify", ind_blocks)
            self.assertIn("ble_notify", ble_blocks)
            self.assertFalse(ble_blocks & wifi_net_blocks)
            single_blocks = {
                block
                for m in manifest
                if m["targetId"] == tid and m["tier"] == "single"
                for block in m["blocks"]
            }
            self.assertEqual(cloud_blocks | ind_blocks | ble_blocks, single_blocks)
        for tid in ("esp8266", "rp2040", "stm32f401"):
            core_names = {m["name"] for m in manifest if m["targetId"] == tid and m["tier"] == "core"}
            self.assertIn(f"{tid}_full_supported", core_names)
            self.assertNotIn(f"{tid}_full_wifi_industrial", core_names)
            self.assertNotIn(f"{tid}_full_wifi_cloud", core_names)
            self.assertNotIn(f"{tid}_full_industrial_bus", core_names)
            self.assertNotIn(f"{tid}_full_ble_sensors", core_names)

    def test_exported_sketches_have_clean_preprocessor_directives(self) -> None:
        if not (REPO_ROOT / "node_modules/.bin/esbuild").is_file():
            self.skipTest("esbuild not installed")
        base_tmp = os.environ.get("KIROCREW_SCRATCH")
        tmp_dir = base_tmp if base_tmp and os.path.isdir(base_tmp) else None
        directive_re = re.compile(r"^\s*#(?:endif|else)\b(.*)$")
        with tempfile.TemporaryDirectory(dir=tmp_dir) as tmp:
            manifest = cases.export_sketches(
                REPO_ROOT,
                Path(tmp),
                list(targets.TARGET_SPECS.keys()),
                ["core", "single"],
            )
            self.assertTrue(manifest)
            for entry in manifest:
                ino_files = list(Path(entry["sketchDir"]).glob("*.ino"))
                self.assertEqual(len(ino_files), 1, f"Expected 1 .ino in {entry['sketchDir']}")
                all_files = ino_files + sorted(Path(entry["sketchDir"]).glob("*.h"))
                self.assertTrue(
                    any(f.name == "pins.h" for f in all_files),
                    f"Expected modular pins.h in {entry['sketchDir']}",
                )
                for src_file in all_files:
                    content = src_file.read_text(encoding="utf-8")
                    self.assertNotIn("#error", content, f"Unexpected #error in {src_file}")
                    for lineno, line in enumerate(content.splitlines(), start=1):
                        match = directive_re.match(line)
                        if match:
                            trailing = re.sub(r"//.*$", "", match.group(1))
                            trailing = re.sub(r"/\*.*?\*/", "", trailing).strip()
                            self.assertEqual(
                                trailing,
                                "",
                                f"Trailing tokens after preprocessor directive at {src_file}:{lineno}: {line}",
                            )


if __name__ == "__main__":
    unittest.main()
