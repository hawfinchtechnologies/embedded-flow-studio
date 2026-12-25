<p align="center">
  <a href="https://hawfinchtechnologies.github.io/embedded-flow-studio/">
    <img src="docs/assets/readme/banner.svg" alt="Embedded Flow Studio: visual firmware engineering for ESP32, ESP8266, RP2040 and STM32" width="100%">
  </a>
</p>

<p align="center">
  <a href="https://github.com/hawfinchtechnologies/embedded-flow-studio/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/hawfinchtechnologies/embedded-flow-studio?display_name=tag&sort=semver&color=38bdf8"></a>
  <a href="https://hawfinchtechnologies.github.io/embedded-flow-studio/"><img alt="Docs" src="https://img.shields.io/badge/Docs-GitHub%20Pages-0ea5e9"></a>
  <a href="https://github.com/hawfinchtechnologies/embedded-flow-studio/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/hawfinchtechnologies/embedded-flow-studio/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/License-Apache_2.0-blue.svg"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/Platforms-Windows%20%7C%20Linux-8b5cf6">
  <img alt="Boards" src="https://img.shields.io/badge/Boards-ESP32%20%7C%20S3%20%7C%20C3%20%7C%20C6%20%7C%20ESP8266%20%7C%20RP2040%20%7C%20STM32-34d399">
</p>

<p align="center">
  <a href="https://hawfinchtechnologies.github.io/embedded-flow-studio/"><b>Product &amp; Docs</b></a> &middot;
  <a href="https://github.com/hawfinchtechnologies/embedded-flow-studio/releases/latest"><b>Download</b></a> &middot;
  <a href="https://hawfinchtechnologies.github.io/embedded-flow-studio/GETTING_STARTED/"><b>Getting Started</b></a> &middot;
  <a href="https://hawfinchtechnologies.github.io/embedded-flow-studio/USER_MANUAL/"><b>User Manual</b></a> &middot;
  <a href="https://hawfinchtechnologies.github.io/embedded-flow-studio/tooling/headless-cli/"><b>CLI</b></a> &middot;
  <a href="https://hawfinch.in"><b>Hawfinch</b></a> &middot;
  <a href="CONTRIBUTING.md"><b>Contribute</b></a>
</p>

> **Visual Firmware Engineering Studio for Embedded Microcontrollers**
> Design, simulate, validate, and deploy bare-metal C++ firmware visually across Espressif, RP2040, and STM32 hardware.

> [!WARNING]
> **Under active development. Not for production use.**
> Features, file formats, and generated firmware can change between releases. Do not use generated firmware in safety-critical, industrial, or production systems without your own review and testing. Always verify pin assignments and power limits on your own hardware before you flash. The software is provided "as is" under the [Apache License 2.0](LICENSE).

## Project Status

| Board | Status | Notes |
|---|---|---|
| ESP32, ESP32-S3, ESP32-C3, ESP32-C6, ESP8266 | Tested | Checked on real ESP32-family hardware. Coverage is still partial, so some blocks and combinations may be untested. |
| Raspberry Pi Pico (RP2040) | **Needs testers** | Pin rules and code generation exist, but they have not been tested on hardware yet. |
| STM32F401 BlackPill | **Needs testers** | Pin rules and code generation exist, but they have not been tested on hardware yet. |

> [!IMPORTANT]
> **Contributors wanted.** If you own an RP2040 or STM32F401 board, please test the starter templates and report what works and what fails. Include your board, your OS, the Embedded Flow Studio version, and the serial output. Open a [bug report](https://github.com/hawfinchtechnologies/embedded-flow-studio/issues/new/choose) or a pull request. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Screenshots

<p align="center">
  <img src="docs/manual/images/workspace-dark.png" alt="Flow canvas with Wi-Fi, debounce, and MQTT blocks, starter presets, and a hardware serial monitor" width="100%">
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/manual/images/simulation-light.png" alt="Live flow simulation with animated signal paths"><br><sub><b>Simulate</b> signal behavior before touching hardware.</sub></td>
    <td width="50%"><img src="docs/manual/images/templates-light.png" alt="Curated starter templates for every supported board"><br><sub><b>Start fast</b> from curated templates for every board.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/manual/images/workspace-light.png" alt="Light theme workspace"><br><sub><b>Light and dark</b> themes.</sub></td>
    <td width="50%"><img src="docs/manual/images/settings-light.png" alt="Settings panel"><br><sub><b>Configure</b> the studio from the settings panel.</sub></td>
  </tr>
</table>

## Why Embedded Flow Studio

| You want to... | Embedded Flow Studio gives you |
|---|---|
| Skip boilerplate | Typed blocks for I/O, sensors, timing, protocols, and cloud that generate readable C++ |
| Avoid wiring mistakes | A pin guard that blocks flash pins, strapping pins, and bus collisions before you flash |
| Test without hardware | A live simulator with board-accurate ADC ranges and a telemetry dashboard |
| Ship from a pipeline | A headless CLI to validate, export C++, flash, and verify audit logs |
| Protect secrets | Encrypted project files and obfuscated credentials in generated firmware |

## How It Works

```mermaid
flowchart LR
    A[Design flow on canvas] --> B[Pin and bus validation]
    B --> C[Simulate and inspect telemetry]
    C --> D[Generate C++ firmware]
    D --> E[arduino-cli compile]
    E --> F[Flash over USB]
    F --> G[Serial monitor and live logs]
```

---

## Overview

**Embedded Flow Studio** is a cross-platform desktop workbench and headless CI/CD CLI for designing deterministic microcontroller firmware without writing boilerplate code by hand. Wire typed hardware, protocol, and logic blocks on a visual canvas, verify electrical and pin safety rules on screen, simulate signal behavior before connecting hardware, and flash verified binaries directly over USB.

### Supported Microcontroller Boards

RP2040 and STM32F401 support is **untested on hardware**. See [Project Status](#project-status).

| Board | Processor & Connectivity | Key Highlights |
|---|---|---|
| **ESP32-WROOM-32** (`esp32`) | Dual-Core 240 MHz · Wi-Fi 4 · BLE 4.2 · ESP-NOW | 12-bit ADC1/ADC2, 16 LEDC PWM channels, `Serial1`/`Serial2`, RTC ext0 deep sleep |
| **ESP32-S3-DevKitC-1** (`esp32s3`) | Dual-Core 240 MHz · Wi-Fi 4 · BLE 5.0 · Native USB | 12-bit ADC1 (`1–10`), 8 LEDC channels, USB CDC on boot, Octal PSRAM & USB pin guards |
| **ESP32-C3** (`esp32c3`) | Single-Core RISC-V 160 MHz · Wi-Fi 4 · BLE 5.0 · Native USB | 12-bit ADC1 (`0–4`), 6 LEDC channels, `Serial1`, GPIO deep-sleep wake (`0–5`), Core 0 tasks |
| **ESP32-C6-DevKitC-1** (`esp32c6`) | Single-Core RISC-V 160 MHz · Wi-Fi 6 · BLE 5.3 · IEEE 802.15.4 · Native USB | 12-bit ADC1 only (`0–6`, zero ADC2 Wi-Fi conflict), 6 LEDC channels, `Serial1`, GPIO wake (`0–7`) |
| **ESP8266** (`esp8266`) | Single-Core 80/160 MHz · Wi-Fi 4 · ESP-NOW | 10-bit `A0` ADC, BearSSL TLS + NTP, SoftwareSerial UART/Modbus, `GPIO16 -> RST` deep sleep (33/35 blocks) |
| **Raspberry Pi Pico** (`rp2040`) | Dual-Core 133 MHz | 12-bit ADC (`GP26–28`), flexible hardware PWM, deterministic industrial I/O |
| **STM32F401 BlackPill** (`stm32f401`) | 84 MHz ARM Cortex-M4 | Precision timers, analog inputs (`PA0–PA3`), industrial control loops |

---

## Core Capabilities

- **35 Typed Visual Blocks (34 Built-In + Subflows):**
  - **Analog & Digital I/O:** Digital input/output, contact debounce, 10-bit/12-bit analog input, and hardware/software PWM output.
  - **Sensors, Displays & Storage:** Native I2C drivers (BMP280, BMP388, SHT31, DHT22/AM2320, MPU6050, INA219, VL53L0X), SSD1306 OLED displays, and rotating SPI SD card loggers.
  - **Timing, Multitasking & Logic:** Interval timers, FreeRTOS tasks (dual-core on ESP32/S3, Core 0 on C3/C6), EMA/SMA/Median filters, thresholds, latches, pulse counters, rate limiters, math scaling, JSON extraction, string formatting, custom C++ blocks, and nested subflows.
  - **Industrial & Serial Buses:** Hardware UART / SoftwareSerial framing, RS485 Modbus RTU master, Modbus TCP client/server, and SX1276/SX1278 LoRa P2P radio links.
  - **Wireless, Cloud & Power:** Wi-Fi station networking, MQTT, Mutual-TLS MQTT (mbedTLS & BearSSL with pinned Root CA), BLE GATT notifications, ESP-NOW peer-to-peer messaging, embedded HTTP status dashboards with mDNS, ArduinoOTA / HTTPS OTA with Root CA verification, deep/light sleep, and live system diagnostics.
- **Hardware-Aware Validation & Pinout Inspector:** Automatically blocks forbidden internal SPI flash pins, flags native USB D+/D-, Octal PSRAM, strapping, ADC2/Wi-Fi coexistence, LEDC channel caps, single-core/UART limits, and shared bus collisions across both top-level flows and nested subflows.
- **Interactive Simulation & Live Telemetry:** Test logic in real time with board-accurate 10-bit and 12-bit ADC sliders, interactive toggles, animated signal paths, a live Serial Monitor, and an auto-scaling multi-channel SVG Telemetry Dashboard with CSV export.
- **Curated Industry Templates & Presets:** Launch quickly with starter presets and 10 curated templates spanning ESP32, ESP32-S3, ESP32-C3, ESP32-C6, ESP8266, and RP2040 with automatic credential sanitization.
- **Security & Enterprise Controls:** AES-256-GCM encrypted `.eflow` project files, compile-time credential obfuscation, PIN-locked parameter mode for shop-floor wiring protection, HMAC-SHA256 tamper-evident audit journals, and signed over-the-air desktop updates.
- **Headless Studio CLI:** Validate flows, export C++ firmware, flash boards over USB, and verify audit logs in automated pipelines (`--flow`, `--target`, `--validate-only`, `--export-cpp`, `--flash`, `--audit-verify`).

### Block Catalog

| Category | Examples | Reference |
|---|---|---|
| Analog and digital I/O | Digital input and output, debounce, analog input, PWM | [Analog & Digital I/O](https://hawfinchtechnologies.github.io/embedded-flow-studio/nodes/analog-digital/) |
| Timing and logic | Interval timers, FreeRTOS tasks, thresholds, latches, pulse counters | [Timing & Logic](https://hawfinchtechnologies.github.io/embedded-flow-studio/nodes/timing-logic/) |
| Data transform | Filters, math scaling, JSON extract, string format, custom C++ | [Data Transformation](https://hawfinchtechnologies.github.io/embedded-flow-studio/nodes/data-transform/) |
| Sensors and storage | I2C sensors, OLED displays, SPI SD logger | [Sensors & Storage](https://hawfinchtechnologies.github.io/embedded-flow-studio/nodes/sensors-storage/) |
| Industrial protocols | RS485 Modbus RTU, Modbus TCP client and server, LoRa P2P | [Industrial Protocols](https://hawfinchtechnologies.github.io/embedded-flow-studio/nodes/industrial-protocols/) |
| Wireless and cloud | Wi-Fi, MQTT, mutual-TLS MQTT, BLE, ESP-NOW, web server, OTA | [Wireless & Cloud](https://hawfinchtechnologies.github.io/embedded-flow-studio/nodes/wireless-cloud/) |
| System and diagnostics | Deep and light sleep, live system stats | [System & Diagnostics](https://hawfinchtechnologies.github.io/embedded-flow-studio/nodes/system-diagnostics/) |

> BLE and FreeRTOS task blocks are ESP32-family only. They show a compatibility badge on ESP8266.

---

## Quick Start

1. **Install Embedded Flow Studio:** Download the latest signed **Windows (`.msi`)** or **Linux (`.deb`, `.rpm`)** installer from [GitHub Releases](https://github.com/hawfinchtechnologies/embedded-flow-studio/releases/latest).
2. **Install `arduino-cli`:** Follow the one-minute setup in the [Getting Started Guide](https://hawfinchtechnologies.github.io/embedded-flow-studio/GETTING_STARTED/). Missing `esp32:esp32` and `esp8266:esp8266` board cores install automatically on first flash.
3. **Connect & Deploy:** Plug your board in over USB (native USB CDC or CP2102/CH340/CH343 bridge), select your target board in the toolbar, click **Simulate** to test logic, and click **Flash** to deploy.

```bash
# Headless CLI examples
embedded-studio --flow ./flows/edge-hub.eflow --target esp32s3 --validate-only --output-format json
embedded-studio --flow ./flows/env-node.eflow --target esp8266 --export-cpp ./build/env-node.ino
embedded-studio --flow ./flows/modbus.eflow --target esp32c6 --port /dev/ttyACM0 --baud 921600 --flash
embedded-studio --audit-verify --output-format json
```

---

## Build from Source

Prerequisites: **Node.js 22 LTS**, **Rust 1.90.0**, and (on Linux) WebKit2GTK/GTK3 development packages (`libwebkit2gtk-4.1-dev libgtk-3-dev libudev-dev librsvg2-dev libssl-dev build-essential`).

```bash
npm ci
npm run tauri dev      # Development desktop workbench
npm run tauri build    # Production desktop bundle
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for verification checks, repository conventions, and PR guidelines.

## Documentation

- **[Product Overview & Documentation Portal](https://hawfinchtechnologies.github.io/embedded-flow-studio/):** Interactive product overview, full searchable documentation, and quick-start links.
- **[Downloads & SHA-256 Checksums](https://hawfinchtechnologies.github.io/embedded-flow-studio/downloads/):** Latest Windows and Linux installers, release manifests, and third-party license notices.
- **[Getting Started Guide](https://hawfinchtechnologies.github.io/embedded-flow-studio/GETTING_STARTED/):** Toolchain setup, automatic board core installation, native USB configuration, and a 5-minute sensor-to-cloud tutorial.
- **[User Manual](https://hawfinchtechnologies.github.io/embedded-flow-studio/USER_MANUAL/):** Complete nine-chapter illustrated manual (also available as a printable PDF).
- **[ESP32 Hardware Reference](https://hawfinchtechnologies.github.io/embedded-flow-studio/HARDWARE_REFERENCE_ESP32/):** Pin safety matrix, strapping pins, ADC1/ADC2 rules, and LEDC limits for ESP32-WROOM-32.
- **[ESP32-S3 / C3 / C6 Hardware Reference](https://hawfinchtechnologies.github.io/embedded-flow-studio/HARDWARE_REFERENCE_ESP32_FAMILY/):** Native USB CDC setup, flash/PSRAM pin guards, single-core vs. dual-core tasks, `Serial1`/`Serial2`, Wi-Fi 6, BLE 5, and IEEE 802.15.4 notes.
- **[ESP8266 Hardware Reference](https://hawfinchtechnologies.github.io/embedded-flow-studio/HARDWARE_REFERENCE_ESP8266/):** NodeMCU / Wemos D1 Mini `D0–D8` pin map, `A0` 10-bit ADC divider rules, fixed HSPI, SoftwareSerial, BearSSL TLS, and `74880` boot log tips.
- **[Headless Studio CLI](https://hawfinchtechnologies.github.io/embedded-flow-studio/tooling/headless-cli/):** Complete flag reference, target IDs, and exit codes for automated pipelines.
- **[Security & Encrypted Projects](https://hawfinchtechnologies.github.io/embedded-flow-studio/EMBEDDED_SECRETS_AND_SECURITY/):** Credential protection, encrypted `.eflow` storage, and signed audit journals.
- **[Release Notes](https://hawfinchtechnologies.github.io/embedded-flow-studio/release-notes/):** Customer-facing summary of every release.

---

## Tech Stack and Project Layout

| Layer | Technology |
|---|---|
| Desktop shell and backend | Tauri 2 with Rust |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, `@xyflow/react`, Zustand |
| Code generation | TypeScript generators in `src/services/codegen/` |
| Flashing | `arduino-cli` driven from the Rust backend |
| Tests | Vitest and React Testing Library, Rust unit tests, strict C++17 compile gate, Python tool tests |

```text
src/               React workbench: components, store, simulation, code generators
src-tauri/src/     Rust backend: targets, validator, flasher, serial monitor, CLI
src-tauri/fuzz/    Parser fuzz targets
tools/             Release, audit, and verification scripts
docs/              User manual, hardware references, block and CLI guides
.github/           CI, release, docs, and fuzz workflows
```

## Security

- Release installers and update manifests are signed. The desktop app only installs updates that verify against its built-in public key.
- Project files can be encrypted, and the audit journal is tamper-evident.
- CI runs secret scanning, static analysis, dependency audits, a dynamic scan of the web view, binary hardening checks, and parser fuzzing.

To report a vulnerability, follow [SECURITY.md](SECURITY.md). Please do not open a public issue.

## FAQ

**Which boards need `arduino-cli`?** All of them. The app uses it to compile and upload. Missing ESP32 and ESP8266 board cores install automatically on first flash.

**Can I use it without hardware?** Yes. You can design, validate, simulate, and export C++ without a board.

**Where do the generated sketches go?** Use **Code** in the toolbar to view and copy them, or `--export-cpp` in the CLI.

**Does it work offline?** Yes, after the board cores are installed. Update checks and cloud blocks need a network.

**Which platforms have installers?** Windows (`.msi`) and Linux (`.deb`, `.rpm`).

## Community

- Ask a question or request a feature in [Issues](https://github.com/hawfinchtechnologies/embedded-flow-studio/issues/new/choose).
- Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).

---

## Contributing & License

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md).

Licensed under the [Apache License, Version 2.0](LICENSE). See [NOTICE](NOTICE) for attribution and trademark notices and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party component licenses.

*Built by [Hawfinch Technologies Private Limited](https://hawfinch.in) &middot; Copyright &copy; 2026.*
