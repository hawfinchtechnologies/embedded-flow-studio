#!/usr/bin/env python3
"""Target, FQBN, board-core, and Arduino library registry for real arduino-cli CI.

Mirrors src-tauri/src/flasher/fqbn.rs and codegen external #include directives.
All command builders return safe argv lists (never shell strings).
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

ARDUINO_CLI_VERSION = "1.6.1"
ARDUINO_CLI_LINUX_X64_SHA256 = (
    "dfc19ec8da960ac5ab8b527a8964ce1ba9252b29bf025971c496efc3294f24c4"
)


@dataclass(frozen=True)
class CoreSpec:
    family: str
    core_id: str
    version: str
    package_index_url: str
    targets: tuple[str, ...]


@dataclass(frozen=True)
class TargetSpec:
    target_id: str
    family: str
    core_id: str
    compile_fqbn: str
    package_index_url: str


CORE_SPECS: dict[str, CoreSpec] = {
    "esp32": CoreSpec(
        family="esp32",
        core_id="esp32:esp32",
        version="3.3.13",
        package_index_url="https://espressif.github.io/arduino-esp32/package_esp32_index.json",
        targets=("esp32", "esp32s3", "esp32c3", "esp32c6"),
    ),
    "esp8266": CoreSpec(
        family="esp8266",
        core_id="esp8266:esp8266",
        version="3.1.2",
        package_index_url="https://arduino.esp8266.com/stable/package_esp8266com_index.json",
        targets=("esp8266",),
    ),
    "rp2040": CoreSpec(
        family="rp2040",
        core_id="rp2040:rp2040",
        version="6.5.0",
        package_index_url=(
            "https://github.com/earlephilhower/arduino-pico/releases/download/global/"
            "package_rp2040_index.json"
        ),
        targets=("rp2040",),
    ),
    "stm32": CoreSpec(
        family="stm32",
        core_id="STMicroelectronics:stm32",
        version="2.12.0",
        package_index_url=(
            "https://github.com/stm32duino/BoardManagerFiles/raw/main/"
            "package_stmicroelectronics_index.json"
        ),
        targets=("stm32f401",),
    ),
}

TARGET_SPECS: dict[str, TargetSpec] = {
    "esp32": TargetSpec(
        target_id="esp32",
        family="esp32",
        core_id=CORE_SPECS["esp32"].core_id,
        compile_fqbn="esp32:esp32:esp32",
        package_index_url=CORE_SPECS["esp32"].package_index_url,
    ),
    "esp32s3": TargetSpec(
        target_id="esp32s3",
        family="esp32",
        core_id=CORE_SPECS["esp32"].core_id,
        compile_fqbn="esp32:esp32:esp32s3:CDCOnBoot=cdc",
        package_index_url=CORE_SPECS["esp32"].package_index_url,
    ),
    "esp32c3": TargetSpec(
        target_id="esp32c3",
        family="esp32",
        core_id=CORE_SPECS["esp32"].core_id,
        compile_fqbn="esp32:esp32:esp32c3:CDCOnBoot=cdc",
        package_index_url=CORE_SPECS["esp32"].package_index_url,
    ),
    "esp32c6": TargetSpec(
        target_id="esp32c6",
        family="esp32",
        core_id=CORE_SPECS["esp32"].core_id,
        compile_fqbn="esp32:esp32:esp32c6:CDCOnBoot=cdc",
        package_index_url=CORE_SPECS["esp32"].package_index_url,
    ),
    "esp8266": TargetSpec(
        target_id="esp8266",
        family="esp8266",
        core_id=CORE_SPECS["esp8266"].core_id,
        compile_fqbn="esp8266:esp8266:nodemcuv2",
        package_index_url=CORE_SPECS["esp8266"].package_index_url,
    ),
    "rp2040": TargetSpec(
        target_id="rp2040",
        family="rp2040",
        core_id=CORE_SPECS["rp2040"].core_id,
        compile_fqbn="rp2040:rp2040:rpipico",
        package_index_url=CORE_SPECS["rp2040"].package_index_url,
    ),
    "stm32f401": TargetSpec(
        target_id="stm32f401",
        family="stm32",
        core_id=CORE_SPECS["stm32"].core_id,
        compile_fqbn="STMicroelectronics:stm32:GenF4:pnum=BLACKPILL_F401CE",
        package_index_url=CORE_SPECS["stm32"].package_index_url,
    ),
}

# Maps every external third-party #include emitted by src/services/codegen/*.ts
# to the exact arduino-cli library identifier (ArduinoJson pinned to v6.21.5).
EXTERNAL_HEADER_TO_LIB: dict[str, str] = {
    "PubSubClient.h": "PubSubClient",
    "ArduinoJson.h": "ArduinoJson@6.21.5",
    "Adafruit_BMP280.h": "Adafruit BMP280 Library",
    "Adafruit_BMP3XX.h": "Adafruit BMP3XX Library",
    "Adafruit_SHT31.h": "Adafruit SHT31 Library",
    "Adafruit_MPU6050.h": "Adafruit MPU6050",
    "Adafruit_Sensor.h": "Adafruit Unified Sensor",
    "Adafruit_INA219.h": "Adafruit INA219",
    "Adafruit_VL53L0X.h": "Adafruit VL53L0X",
    "Adafruit_GFX.h": "Adafruit GFX Library",
    "Adafruit_SSD1306.h": "Adafruit SSD1306",
    "ModbusMaster.h": "ModbusMaster",
    "LoRa.h": "LoRa",
}

NETWORK_ONLY_LIBS: frozenset[str] = frozenset({"PubSubClient"})


def resolve_families(family: str) -> list[str]:
    if family == "all":
        return list(CORE_SPECS.keys())
    if family not in CORE_SPECS:
        raise ValueError(f"Unknown core family '{family}'. Expected one of: {', '.join(CORE_SPECS)}, all")
    return [family]


def resolve_targets(family: str, target: str | None = None) -> list[TargetSpec]:
    if target:
        if target not in TARGET_SPECS:
            raise ValueError(f"Unknown target '{target}'. Expected one of: {', '.join(TARGET_SPECS)}")
        return [TARGET_SPECS[target]]
    specs: list[TargetSpec] = []
    for fam in resolve_families(family):
        for tid in CORE_SPECS[fam].targets:
            specs.append(TARGET_SPECS[tid])
    return specs


def required_libs_for_family(family: str) -> list[str]:
    seen: list[str] = []
    for lib in EXTERNAL_HEADER_TO_LIB.values():
        if family in ("rp2040", "stm32") and lib in NETWORK_ONLY_LIBS:
            continue
        if lib not in seen:
            seen.append(lib)
    if family == "stm32" and "SD" not in seen:
        seen.append("SD")
    return seen


def build_core_index_cmd(cli: str, core: CoreSpec) -> list[str]:
    return [
        cli,
        "core",
        "update-index",
        "--additional-urls",
        core.package_index_url,
    ]


def build_core_install_cmd(cli: str, core: CoreSpec) -> list[str]:
    return [
        cli,
        "core",
        "install",
        f"{core.core_id}@{core.version}",
        "--additional-urls",
        core.package_index_url,
    ]


def build_lib_install_cmd(cli: str, libs: list[str]) -> list[str]:
    return [cli, "lib", "install", *libs]


def build_compile_cmd(
    cli: str,
    target: TargetSpec,
    sketch_dir: Path,
    build_dir: Path,
) -> list[str]:
    return [
        cli,
        "compile",
        "--fqbn",
        target.compile_fqbn,
        "--warnings",
        "default",
        "--build-path",
        str(build_dir),
        str(sketch_dir),
    ]
