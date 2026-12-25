# Headless Studio CLI for CI/CD Pipelines

Embedded Flow Studio includes a headless CLI mode built directly into the desktop binary. When invoked with command-line flags, it executes validation, code generation, flashing, and audit verification without initializing the GUI window.

---

## CLI Command Syntax

```bash
embedded-studio [OPTIONS]
```

### Options Reference

| Flag | Arguments | Description |
|---|---|---|
| `--flow` | `<path>` | Path to `.eflow` or JSON flow file. |
| `--target` | `<target>` | Override target MCU (`esp32`, `esp32s3`, `esp32c3`, `esp32c6`, `esp8266`, `rp2040`, `stm32f401`). |
| `--port` | `<port>` | Serial port for flashing (e.g., `/dev/ttyUSB0`, `/dev/ttyACM0`, or `COM3`). |
| `--baud` | `<rate>` | Upload baud rate (default `115200`; `9600–921600` for ESP8266, `9600–2000000` for ESP32 family). |
| `--validate-only` | None | Runs hardware constraint validation without compiling. |
| `--export-cpp` | `<file>` | Generates and exports C++ firmware to disk. |
| `--flash` | None | Compiles and flashes firmware to the physical device. |
| `--output-format` | `<text\|json>` | Output format (`json` is ideal for CI runner parsing). |
| `--audit-verify` | None | Verifies the cryptographic audit journal. |
| `--audit-export` | `<file>` | Exports signed audit events to a destination file. |

---

## Supported `--target` Values

| Target ID | Board | Default Upload Notes |
|---|---|---|
| `esp32` | ESP32-WROOM-32 | Dual-core, `esp32:esp32` core |
| `esp32s3` | ESP32-S3-DevKitC-1 | Dual-core, native USB CDC enabled automatically (`CDCOnBoot=cdc`) |
| `esp32c3` | ESP32-C3 (DevKitM / SuperMini) | Single-core RISC-V, `Serial1`, native USB CDC enabled automatically |
| `esp32c6` | ESP32-C6-DevKitC-1 | Wi-Fi 6 + BLE 5.3 + IEEE 802.15.4, native USB CDC (`esp32:esp32 >= 3.0.0`) |
| `esp8266` | ESP8266 (NodeMCU / D1 Mini) | `esp8266:esp8266` core, 10-bit `A0`, BearSSL TLS, SoftwareSerial |
| `rp2040` | Raspberry Pi Pico (RP2040) | `rp2040:rp2040` core |
| `stm32f401` | STM32F401 BlackPill | `STMicroelectronics:stm32` core |

---

## Practical CI/CD Examples

```bash
# Validate an ESP32-S3 flow with machine-readable JSON diagnostics
embedded-studio --flow ./flows/edge-hub.eflow --target esp32s3 --validate-only --output-format json

# Validate an ESP32-C3 battery sensor flow (enforces GPIO 0-5 sleep wake and Core 0)
embedded-studio --flow ./flows/battery-node.eflow --target esp32c3 --validate-only

# Export ESP8266 BearSSL + I2C firmware without opening the desktop window
embedded-studio --flow ./flows/env-node.eflow --target esp8266 --export-cpp ./build/env-node.ino

# Compile and flash an ESP32-C6 over native USB on a self-hosted runner
embedded-studio --flow ./flows/modbus-bridge.eflow --target esp32c6 --port /dev/ttyACM0 --baud 921600 --flash

# Verify HMAC-SHA256 audit journal integrity and export a compliance copy
embedded-studio --audit-verify --output-format json
embedded-studio --audit-export /var/log/embedded-studio/audit-release.jsonl
```

---

## Standard Exit Codes

- `0`: Success (validation passed, export completed, flash succeeded, or audit verified).
- `1`: Validation diagnostic failure, unsupported target ID, invalid flag, or tampered audit log.
- `2`: Toolchain error (compiler not found, upload failed, port not found, or file write error).
