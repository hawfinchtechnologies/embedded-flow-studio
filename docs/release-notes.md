# Release Notes

Stay up to date with installer releases, hardware driver additions, visual workflow improvements, and security enhancements in **Embedded Flow Studio**.

---

## Version 0.9.0 (2026-12-25)

- **Open-Source Release under Apache License 2.0:** Embedded Flow Studio is now openly licensed under the **Apache License, Version 2.0**, with attribution and trademark notices in `NOTICE` and updated Windows and Linux installer license notices.
- **GitHub Releases & Over-the-Air Updates:** Desktop installers, SHA-256 checksums, release manifests, and documentation are now delivered through GitHub Releases and GitHub Pages.
- **Includes All Enhancements Through 0.8.6:** All visual blocks, board profiles, simulation improvements, multi-input Modbus mapping, and ESP32-S3 serial diagnostics are included in this release.

---

## Version 0.8.6 (2026-12-20)

- **Multi-Input Modbus TCP & RTU Register Mapping:** Connecting multiple inputs to a **Modbus TCP** or **Modbus RTU** block now maps each input to its own sequential holding register with live simulator parity and validation against overlapping register ranges.
- **Reliable ESP32-S3 IP Address Display in Serial Monitor:** Improved USB serial enumeration timing and connection handshake handling so **ESP32-S3** boards consistently print their assigned Wi-Fi IP address in the Serial Monitor.

---

## Version 0.8.5 (2026-12-17)

- **Release Verification Maintenance:** Removed an external parser dependency from automated release-verification tests so desktop security checks pass across minimal build environments.

---

## Version 0.8.4 (2026-12-17)

- **Security & Build Maintenance:** Updated build-toolchain dependencies to resolve a moderate security advisory and keep automated release verification passing.

---

## Version 0.8.3 (2026-12-16)

- **Mandatory Target Silicon Selection & Clear Flashing Notices:** Flashing now requires explicitly selecting a **Target Silicon** board profile in the left sidebar instead of silently assuming a default board. Clicking **Flash** without a selected board displays a clear on-screen notice and focuses the board selector, and hardware mismatch prompts and flashing errors or completion updates are shown directly in on-screen notifications.
- **Combined Multi-Input MQTT Status Snapshots:** Connecting two or more **Digital Input** blocks (directly or through **Debounce** blocks) to an **MQTT Publisher** or **Enterprise TLS MQTT** block now publishes all connected input states together in a single combined JSON snapshot message (`{"inputs":[...]}`) instead of separate per-pin messages, with matching live simulator output while preserving single-input compatibility.
- **Multi-Output MQTT Subscriber Fan-Out:** Connecting one **MQTT Subscriber** to multiple **Digital Output** blocks (and mixed downstream blocks) now builds cleanly across ESP32, ESP32-S3, ESP32-C3, ESP32-C6, and ESP8266 boards so a single command message can switch multiple outputs together.

---

## Version 0.8.2 (2026-12-11)

- **Automated Security Verification Reporting:** Streamlined automated stress-testing summaries and archived full per-target diagnostic reports as downloadable release-verification artifacts.

---

## Version 0.8.1 (2026-12-11)

- **Build Verification Maintenance:** Refined release-pipeline false-positive filters for synthetic hardware test fixtures while preserving strict automated credential protection across repository history.

---

## Version 0.8.0 (2026-12-10)

- **Tier 1 Multi-Board Support (ESP32-S3, ESP32-C3, ESP32-C6 & ESP8266):** Added full end-to-end visual design, validation, simulation, C++ firmware generation, and USB flashing support for **ESP32-S3-DevKitC-1**, **ESP32-C3 (DevKitM / SuperMini)**, **ESP32-C6-DevKitC-1**, and **ESP8266 (NodeMCU / Wemos D1 Mini)** alongside classic ESP32, RP2040, and STM32F401.
- **Native USB Detection & Automatic Board Core Setup:** Automatically detects native USB Serial/JTAG ports (`/dev/ttyACM*`, `COMx`, `/dev/cu.usbmodem*`) and CH343/CP2102/CH340 bridges, enables USB CDC On Boot (`CDCOnBoot=cdc`) for ESP32-S3/C3/C6 serial output, reports installed compiler cores in System Diagnostics, and installs missing `esp32:esp32` or `esp8266:esp8266` cores automatically during flashing.
- **Hardware-Aware Validation, Pinout Inspector & Board Switching:** Enforces board-specific internal SPI flash blocks, native USB D+/D- and ESP32-S3 Octal PSRAM warnings, ADC1/ADC2 Wi-Fi coexistence, LEDC channel limits, single-core Core 0 / `Serial1` rules on C3/C6, ESP8266 `GPIO16` / `A0` 10-bit / fixed HSPI / SoftwareSerial constraints, shared I2C bus checks, and nested subflow validation, with automatic pin reconciliation and one-click stale-node recovery when switching boards.
- **ESP8266 Protocol Engine & Compatibility Badges:** Supports 33 of 35 blocks natively on ESP8266—including BearSSL Mutual-TLS MQTT with NTP time sync and compact 1024-byte buffers, ESP-NOW, HTTP Web Server + mDNS, ArduinoOTA / HTTPS OTA, SoftwareSerial UART & Modbus RTU, 10-bit `A0` simulation, and `GPIO16 -> RST` deep sleep—while clearly badging BLE GATT and FreeRTOS Task blocks as ESP32-family only.
- **HTTPS OTA Root CA Verification & Five New Curated Templates:** Added optional PEM Root CA pinning for HTTPS OTA firmware updates (with plaintext HTTP warnings), updated the Headless CLI (`--target` for all seven boards), added five curated starter templates for ESP32-S3, ESP32-C3, ESP32-C6, and ESP8266, and published dedicated Hardware Reference guides for the ESP32-S3/C3/C6 and ESP8266 families.

---

## Version 0.7.16

- **Release Packaging Alignment:** Aligned desktop runtime package versions across release builds for reliable installer and over-the-air update generation.

---

## Version 0.7.15

- **Built-In Over-the-Air Software Updates:** Added automatic background update checks on desktop startup plus one-click manual checks from the top toolbar and **Settings → System & Logs → Software Updates**.
- **Guided Update Experience:** Added a dedicated **Software Update** dialog displaying version details, formatted release highlights, live download progress, clear error handling with retry, and one-click restart after verified installation.
- **Cryptographically Signed Release Delivery:** Published signed update manifests alongside Windows (`.msi`) and Linux (`.deb`, `.rpm`) installers so every desktop upgrade is authenticated before installation.

---

## Version 0.7.14

- **Windows MSI Installer Consolidation:** Standardized Windows release distribution on the enterprise `.msi` installer package for consistent workstation and managed rollouts.

---

## Version 0.7.13

- **Health Diagnostic & Build Reliability:** Strengthened automated system-health validation checks and refreshed desktop permission manifests for consistent release verification.

---

## Version 0.7.12

- **Build Verification Maintenance:** Refined release-pipeline false-positive filters for synthetic test fixtures while preserving strict automated credential protection across repository history.

---

## Version 0.7.11

- **Hardened Offline & Air-Gapped Desktop Security:** Removed external font network requests, tightened browser-view security policies and desktop permissions to least privilege, and enforced secure HTTPS timestamping for Windows installers.
- **Stronger Project & Audit Log Protection:** Added strict path, extension, and symlink validation on audit log exports, enforced restricted file permissions (`0600`) on local workspace and audit files, capped oversized project imports (`16 MB`), and flagged malformed entries during audit journal verification.
- **Dependency & Build Integrity Updates:** Updated core platform dependencies to address upstream security advisories, removed unused shell integration plugins, and enabled binary symbol stripping in release builds.

---

## Version 0.7.10

- **Direct Installer Portal:** Added the dedicated Downloads portal with one-click Windows (`.msi`, `-setup.exe`) and Linux (`.deb`, `.rpm`) installers, SHA-256 verification manifests, and bundled license notices.
- **Streamlined Product Documentation:** Reorganized navigation across Overview, Downloads, Getting Started, the User Manual, the Block Reference, Studio Tools, and Hardware & Security guides, with refined visual icons and printable manual access.

---

## Version 0.7.8

- **Complete Block Code Generation & Hardware Fidelity:**
  - **Web Server:** Escaped live telemetry fields in the built-in HTML status page and `/api/status`, added `/api/toggle` command dispatch into downstream triggers, and gated dashboard action controls cleanly on REST and edge configuration.
  - **Bluetooth Low Energy (BLE GATT):** Added thread-safe characteristic write buffering, configurable notification throttling intervals, and duplicate-payload suppression.
  - **Mutual-TLS MQTT:** Enabled compile-time credential masking, safe PEM certificate embedding, bidirectional `trigger` and `received` message routing, and conditional mutual-TLS client key binding.
  - **Industrial Buses & Storage:** Completed RS485 Modbus RTU FC06 write and unconditional error status reporting, LoRa P2P received-packet (`rx`, `rssi`, `snr`) and transmit triggers, UART receive/transmit direction framing with custom delimiters, and rotation-safe SPI SD Card logging with byte-count reporting.
  - **Timing, Analog, Logic & Subflows:** Added FreeRTOS timer re-arm and enable/disable controls, selectable raw/voltage ADC sampling, resettable pulse counters with overflow pulses, multi-slot persistent string formatting, and nested collision-free Subflow grouping and flattening.

---

## Version 0.7.7

- **FreeRTOS Multitasking (`rtos_task`):** Dedicated multi-core background task execution with configurable core affinity, priority, stack allocation, and enable gating.
- **Power Management (`deep_sleep`):** Deep and light sleep cycles with timed interval and RTC pin wakeups following network flushes.
- **ESP-NOW Wireless (`esp_now`):** Peer-to-peer low-latency ESP32 radio transmit and receive routing with unicast MAC filtering and broadcast modes.
- **Over-the-Air Firmware Updates (`ota_update`):** Protected ArduinoOTA and HTTP/HTTPS firmware update triggers with lifecycle status reporting.
- **Modbus TCP Client & Server (`modbus_tcp`):** TCP register read/write client polling (`FC03`, `FC06`, `FC16`) and standalone Wi-Fi Modbus server support with standard exception codes.

---

## Version 0.7.6

- **Hardware I²C Drivers & Live Telemetry:** Native device drivers for BMP280, BMP388, SHT31, DHT22/AM2320, MPU6050, INA219, and VL53L0X sensors, debounced digital inputs, and dual-line SSD1306 OLED status formatting.
