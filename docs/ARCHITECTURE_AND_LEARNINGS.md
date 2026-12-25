# Embedded Flow Studio — Architecture & Technical Learnings

This document captures the empirical technical learnings, hardware invariants, and architectural decisions established during development. It serves as the single source of truth so that future engineers and agents do not re-encounter solved failure modes.

---

## 1. Zero-Configuration Native Flasher vs Simulation Stubs

### The Failure Mode
Initially, the desktop app's flasher service (`src-tauri/src/flasher/mod.rs`) contained simulation delays (`tokio::time::sleep`). When users clicked **"Flash Hardware"**, the UI progressed to 100%, but the physical silicon never received machine code. The board continued running whatever previous firmware was resident in flash memory (e.g., an old `WiFiManager` / `MODBUS-DEVICE` sketch).

### The Architecture Established
- **Autonomous Toolchain Detection**: The Rust backend scans the host OS for compiler binaries (such as `arduino-cli` bundled in `/Applications/Arduino IDE.app`, `/opt/homebrew/bin/`, `%LOCALAPPDATA%`, or `/usr/local/bin/`).
- **Headless Compilation & Upload**: The platform generates C++ source from the React Flow canvas AST into an isolated per-session UUID directory (`std::env::temp_dir().join("efs_build_<uuid>")`), compiles with the Xtensa toolchain (`--fqbn esp32:esp32:esp32`), and uploads directly to bare-metal silicon.
- **RAII Automatic Cleanup**: A `TempWorkspaceGuard` implementing `Drop` ensures temporary source files containing user intellectual property are automatically removed from disk upon compilation completion or error.
- **Zero Simulation**: Flashing either succeeds on the physical hardware or emits a strongly typed, actionable error with the exact compiler or serial output.

---

## 2. macOS Serial Port Discovery Architecture

### The Failure Mode
Linux platforms expose serial devices under `/sys/class/tty` and `/dev/ttyUSB*`. Early code relied on sysfs traversal, which returns zero devices on macOS (Darwin/IOKit), rendering connected ESP32 boards invisible.

### The Architecture Established
- **Cross-Platform Serial Interrogation**: Replaced manual sysfs file reads with the `serialport` crate (`v4.10.1`), interfacing directly with macOS IOKit (`IOSerialBSDClient` and `IOUSBHostDevice`), Linux udev, and Windows kernel devices.
- **Callout vs Dial-in Devices**: On macOS, every USB serial port creates both `/dev/tty.*` (dial-in) and `/dev/cu.*` (call-out).
  - Opening `/dev/tty.*` blocks until the hardware DCD line asserts.
  - Opening `/dev/cu.*` opens immediately without blocking.
  - The scanner explicitly chooses `/dev/cu.*` paths (e.g. `/dev/cu.usbserial-51850278031`) and filters out dial-in duplicates.
- **Virtual Port Filtering**: Filters out non-hardware devices like Bluetooth audio devices (`/dev/cu.JBLTuneBuds2`) and virtual debug ports.

---

## 3. ESP32-PICO Silicon Invariants (GPIO 16/17 Flash Bus Conflict)

### The Failure Mode
Assigning GPIO 16 as a digital output (`pinMode(16, OUTPUT)`) caused the ESP32 to immediately crash upon booting with:
```text
--- [EMBEDDED FLOW STUDIO] Target Runtime Starting ---
rst:0x8 (TG1WDT_SYS_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)
```
The chip entered an infinite bootloop, repeatedly triggering a Timer Group 1 Watchdog Timer Reset (`TG1WDT_SYS_RESET`).

### The Hardware Cause
The physical board is an **ESP32-PICO-V3-02** (System-in-Package with internal embedded Flash and PSRAM).
- On standard ESP32-WROOM modules, GPIO 16/17 are available for general I/O.
- On **ESP32-PICO-D4 / PICO-V3 / ESP32-WROVER**, GPIO 16 and GPIO 17 are wired internally to the chip's internal SPI flash / PSRAM interface.
- Calling `pinMode(16, OUTPUT)` seizes the internal SPI clock/chip-select line, blocking the CPU from reading instructions from flash memory, triggering an instant watchdog panic.

### The Architecture Established
- **Safe Pin Defaults**: Default digital outputs in the UI and node templates are permanently changed from `GPIO 16` to **`GPIO 2`** (the standard on-board LED / safe output pin on all ESP32 variants).
- **Hardware Profile Warnings**: `src-tauri/src/targets/esp32.rs` explicitly tags GPIO 16 and 17 with warnings preventing their assignment on PICO and WROVER modules.

---

## 4. Baud Rate Stability on Embedded Flash (`115200` vs `921600`)

### The Failure Mode
Flashing failed with:
```text
A fatal error occurred: Unable to verify flash chip connection (Invalid head of packet (0xE0): Possible serial noise or corruption.).
Failed uploading: uploading error: exit status 2
```

### The Hardware Cause
By default, standard ESP32 upload scripts attempt to burst write operations at **`921600 baud`**.
On WCH CH9102 USB-to-UART bridges coupled with ESP32-PICO embedded flash, 921600 baud creates high-frequency line jitter and packet framing corruption over macOS USB drivers.

### The Architecture Established
- In `src-tauri/src/flasher/mod.rs`, the upload FQBN explicitly forces safe upload speed:
  ```text
  esp32:esp32:esp32:UploadSpeed=115200
  ```
- Upload at 115200 baud is 100% stable, deterministic, and verifies SHA256 checksums with zero packet drops.

---

## 5. Autonomous Background Library Resolution

### The Architecture Established
- When any flow node is added to the canvas that requires external embedded libraries (e.g. `PubSubClient`, `ArduinoJson`):
  1. The flasher service inspects the generated sketch headers (`#include <PubSubClient.h>`).
  2. The flasher queries the local library registry (`arduino-cli lib list`).
  3. If missing, it automatically invokes `arduino-cli lib install <library>` in the background before compiling.
  4. Core libraries (`<WiFi.h>`, `<WebServer.h>`, `<ESPmDNS.h>`, `<esp_now.h>`, `<esp_sleep.h>`) are recognized as built-in to the ESP32 core and skip external fetching.

---

## 6. Typed Visual Dataflow Architecture

### The Architecture Established
- **Type-Safe Sockets (`TypedHandle.tsx`)**: Ports enforce semantic typing using visual color codes:
  - **Digital** (`#0A84FF`): Binary HIGH/LOW, relay states.
  - **Analog** (`#FF9F0A`): Continuous numeric values, ADC, and PWM duty cycles.
  - **String** (`#30D158`): Text payloads, JSON buffers, MQTT topics.
  - **Trigger** (`#BF5AF2`): Instantaneous execution pulses.
- **Event-Driven Egress & Transformation Pipeline**:
  - `mqtt_sub` $\rightarrow$ `json_extract` $\rightarrow$ `math_map` / `threshold` / `custom_code` $\rightarrow$ `pwm_out` (`ledcWrite`) / `gpio_out` (`digitalWrite`).
  - **Zero-Heap Execution**: Messages in `onMqttMessage()` are deserialized via stack-allocated `StaticJsonDocument<256> doc`, completely avoiding dynamic heap fragmentation.
