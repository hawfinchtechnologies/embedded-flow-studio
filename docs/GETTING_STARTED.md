# Getting Started with Embedded Flow Studio

Welcome to **Embedded Flow Studio (EFS)** — the visual desktop IDE and firmware development environment that compiles deterministic visual dataflow logic directly into bare-metal C++ firmware for modern microcontrollers.

Whether you are designing an edge IoT telemetry gateway on an **ESP32**, **ESP32-S3**, **ESP32-C3**, **ESP32-C6**, or **ESP8266**, an industrial controller on a **Raspberry Pi Pico (RP2040)**, or a motor control loop on an **STM32**, this guide walks you through environment setup, building your first flow, verifying it in live simulation, and flashing physical hardware.

---

## Choose Your Workflow Surface

Embedded Flow Studio provides three complementary workflow surfaces:

- **[Studio Desktop App](#step-3-tutorial-your-first-embedded-flow-in-5-minutes):** Interactive visual workbench with a 3-zone toolbar, drag-and-drop Component Palette, Presets menu, live circuit simulation, resizable bottom drawer (Serial Monitor, Telemetry Dashboard, Pinout Inspector, System Logs), and Time Machine history.
- **[Headless Studio CLI](#running-via-the-headless-cli-cicd):** Zero-GUI command-line runner (`embedded-studio`) for flow validation, C++ export, firmware flashing, and audit verification inside CI/CD pipelines.
- **[Bare-Metal Runtime](manual/01-welcome-and-setup.md):** Direct-to-silicon C++ code generation with bounded buffers and zero interpreter overhead.

---

## System Prerequisites

| Requirement | Minimum Specification | Recommended |
|---|---|---|
| **Operating System** | Ubuntu 20.04+, macOS 12.0+, Windows 10/11 (64-bit) | Ubuntu 22.04 LTS / macOS Sonoma / Windows 11 |
| **Compiler Toolchain** | `arduino-cli` v0.35.0+ | `arduino-cli` latest stable |
| **Hardware Link** | USB-C or Micro-USB data cable | Shielded USB data cable (Native USB CDC / CP2102 / CH340 / CH343 / FTDI) |

---

## Desktop Installer & Legal Notices

Download the latest installers from the **[Release Downloads Portal](downloads.md)** (`Windows .msi` and `Linux .deb` / `.rpm`):

- **Windows (`.msi`)**: Launches with a branded Hawfinch Technologies Private Limited setup wizard, displays the **Apache License, Version 2.0** agreement for acceptance before installing, and places `LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md`, and `THIRD_PARTY_LICENSES.html` inside the installation directory (`$INSTDIR`).
- **Linux (`.deb` / `.rpm`)**: Installs the desktop application along with `LICENSE` (`copyright`), `NOTICE`, and `THIRD_PARTY_NOTICES.md` under `/usr/share/doc/embedded-studio/` and the application resource directory.
- **Built-In Software Updates**: The desktop application automatically checks for new signed releases in the background on startup. When an update is available, an unobtrusive version badge appears in the top-right toolbar. Click the badge — or open **Settings → System & Logs → Software Updates** — to review release highlights, download and verify the signed package with live progress, and restart with one click.

---

## Step 1: Install the Compiler Toolchain

Embedded Flow Studio uses `arduino-cli` to compile generated sketches into machine binaries and flash them over USB serial.

=== "Linux"

    ```bash
    curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | sh
    sudo mv bin/arduino-cli /usr/local/bin/
    arduino-cli version
    ```

=== "macOS"

    ```bash
    brew install arduino-cli
    arduino-cli version
    ```

=== "Windows (PowerShell)"

    ```powershell
    winget install Arduino.arduino-cli
    arduino-cli version
    ```

### 1.1 Automatic & Manual Board Core Setup
Embedded Flow Studio detects installed board cores automatically in **System Diagnostics** and installs missing `esp32:esp32` or `esp8266:esp8266` packages on demand the first time you click **Flash**. For offline workstations or CI/CD runners, pre-install the board cores with:

```bash
arduino-cli config init
arduino-cli config set board_manager.additional_urls \
  https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json \
  https://arduino.esp8266.com/stable/package_esp8266com_index.json \
  https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json \
  https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json
arduino-cli core update-index
arduino-cli core install esp32:esp32 esp8266:esp8266 rp2040:rp2040 STMicroelectronics:stm32
```

!!! note "ESP32-C6 Core Version"
    **ESP32-C6** requires `esp32:esp32` core **3.0.0 or newer**. Run `arduino-cli core upgrade esp32:esp32` if an older 2.x release is installed.

### 1.2 Native USB & Serial Port Permissions (Linux / Windows)
Studio automatically detects native USB Serial/JTAG boards (**ESP32-S3, ESP32-C3, ESP32-C6**, appearing as `/dev/ttyACM*` on Linux, `COMx` on Windows, or `/dev/cu.usbmodem*` on macOS) as well as CP2102, CH340, CH343, and FTDI USB-to-serial adapters.

On Linux, grant access to both `/dev/ttyUSB*` and `/dev/ttyACM*` ports by joining the `dialout` group:

```bash
sudo usermod -aG dialout $USER
# Log out and log back in for group changes to apply
```

!!! tip "Windows USB Serial Drivers"
    Native USB boards (**ESP32-S3, ESP32-C3, ESP32-C6**) use Windows' built-in USB CDC driver automatically. For boards with a separate UART bridge chip, install the matching driver: **Silicon Labs CP2102/CP2104**, **WCH CH340/CH341/CH343**, or **FTDI FT232R**.

---

## Step 2: System Health Diagnostics

Before creating your first flow, verify toolchain readiness:

1. Launch **Embedded Flow Studio**.
2. In the right zone of the **3-zone top toolbar**, click the **Health** status indicator (or open **Settings → System Diagnostics**).
3. Studio verifies `arduino-cli`, installed board cores (`esp32:esp32`, `esp8266:esp8266`, `rp2040`, `stm32`), serial port access, build workspace write permissions, and the 256-bit platform key.
4. Click **Auto-Fix** if any required library or board package is missing.

---

## Step 3: Tutorial — Your First Embedded Flow in 5 Minutes

Build a complete soil-moisture monitoring and pump-control flow:
- Sample an analog sensor on **GPIO 34** (`adc_in`).
- Smooth noise with an **Exponential Moving Average** (`signal_filter`).
- Compare readings against a **2.50V threshold** (`threshold`).
- Drive a pump relay on **GPIO 2** (`gpio_out`).
- Format a JSON payload (`string_format`) and publish over MQTT (`wifi` + `mqtt_pub`).

```text
┌──────────────┐         ┌───────────────┐         ┌─────────────┐         ┌──────────┐
│  adc_in      │ Analog  │ signal_filter │ Analog  │  threshold  │ Digital │ gpio_out │
│  Pin: GPIO34 ├────────>│ Type: EMA     ├────┬───>│  Op: < 2.5V ├────────>│ Pin: 2   │
└──────────────┘         └───────────────┘    │    └─────────────┘         └──────────┘
                                              │    ┌───────────────┐       ┌──────────┐
                                              └───>│ string_format │String │ mqtt_pub │
                                                   │ JSON payload  ├──────>│ /telemetry
                                                   └───────────────┘       └──────────┘
```

### 3.1 Select Your Target Silicon (or Load a Preset)
1. In the **center zone** of the 3-zone toolbar, choose your board (**ESP32**, **ESP32-S3**, **ESP32-C3**, **ESP32-C6**, **ESP8266**, **RP2040**, or **STM32**) from the target silicon dropdown.
2. To explore a complete reference circuit immediately, open the **Presets** menu or **Templates** browser (featuring curated flows for ESP32, ESP32-S3, ESP32-C3, ESP32-C6, ESP8266, and RP2040). To build from scratch on ESP32, continue below.

### 3.2 Drag and Drop Nodes from the Component Palette
1. **Analog Input (`adc_in`):** Open **Sensors & Inputs** in the left **Component Palette**, drag **`adc_in`** onto the canvas (or click to insert), and configure **ADC Pin** = `34`, **Attenuation** = `11dB`, **Sample Rate** = `500 ms`.
2. **Noise Filter (`signal_filter`):** Drag **`signal_filter`** from **Data & Logic**, set **Filter Type** = `EMA` and **Alpha** = `0.25`, then wire `adc_in.voltage` → `signal_filter.in`.
3. **Safety Comparator (`threshold`):** Drag **`threshold`**, set **Operator** = `<` and **Threshold** = `2.50`, then wire `signal_filter.out` → `threshold.in`.
4. **Actuator Relay (`gpio_out`):** Drag **`gpio_out`**, set **Pin** = `2`, and wire `threshold.out` → `gpio_out.state`.
5. **Telemetry Publishing (`string_format`, `wifi`, `mqtt_pub`):**
   - Drag **`string_format`**, set **Template** to `{"soil_voltage": {{slot_0}}, "status": "active"}`, and wire the filtered reading to **`slot_0`**.
   - Drag **`wifi`** (enter SSID/password) and **`mqtt_pub`** (set Broker and Topic `sensors/soil/moisture`), then wire `string_format.text` → `mqtt_pub.payload`.

---

## Step 4: Real-Time In-Browser Simulation

Test circuit logic before flashing physical silicon:

1. Click **Simulation** in the center toolbar.
2. Adjust the interactive **Voltage Slider (0.0V–3.3V)** on `adc_in`:
   - Above `2.50V`: `threshold` switches `LOW` and `gpio_out` turns OFF.
   - Below `2.50V`: `threshold` switches `HIGH` and `gpio_out` illuminates green.
3. Active wires glow emerald green with animated pulses; hover any wire to inspect live values.
4. Use **Play**, **Pause**, **Step**, and the **Speed** selector (`0.5x`–`5x`) to inspect individual ticks.

!!! note "Simulation Parity"
    The interactive simulator evaluates the same mathematical operators, hysteresis bands, and state machines emitted into generated firmware.

---

## Step 5: Bare-Metal Compilation & Flashing

1. Connect your microcontroller via USB and select its serial port (e.g., `/dev/ttyUSB0` or `COM3`) in the center toolbar.
2. Click **Flash Firmware** in the right zone of the toolbar.
3. Studio validates pin safety, generates C++ firmware, compiles via `arduino-cli`, and uploads over serial.
4. Watch real-time compiler output and upload progress inside the **resizable bottom drawer** (drag its top divider bar up or down to resize, or collapse it when editing large flows).

---

## Step 6: Live Telemetry & Observability

1. Open the **Telemetry Dashboard** tab inside the resizable bottom drawer.
2. JSON lines emitted over serial (such as `{"soil_voltage": 2.14}`) plot automatically on the auto-scaling multi-channel SVG chart.
3. Switch time windows (`60s`, `5m`, `30m`), toggle channel pills, hover for timestamped crosshair readouts, or click **Export CSV** to download captured data.

---

## Running via the Headless CLI (CI/CD)

Execute Embedded Flow Studio without a GUI inside automated GitLab CI or GitHub Actions pipelines:

```bash
# Validate flow constraints for any supported target (exits 0 on pass, 1 on validation error)
embedded-studio --flow ./flows/gateway.eflow --target esp32s3 --validate-only --output-format json

# Export deterministic C++ firmware sketch
embedded-studio --flow ./flows/gateway.eflow --target esp8266 --export-cpp ./build/firmware.ino

# Compile and flash hardware on a self-hosted runner (supports native USB /dev/ttyACM0)
embedded-studio --flow ./flows/gateway.eflow --target esp32c6 --port /dev/ttyACM0 --baud 921600 --flash

# Verify HMAC-SHA256 audit journal integrity
embedded-studio --audit-verify --output-format json
```

---

## Next Steps — Explore More Capabilities

- **[Complete Block Reference](manual/06-block-reference.md):** Full catalog of I²C sensors, OLED displays, Modbus RTU/TCP, LoRa P2P, BLE GATT, ESP-NOW, and background tasks.
- **[Multi-Device Topology Studio](manual/07-studio-tools-and-security.md#multi-device-topology-studio-etopology):** Orchestrate distributed MCU networks and export `.etopology` bundles.
- **[Flow Diff & Time Machine](manual/07-studio-tools-and-security.md#time-machine-version-history):** Inspect visual graph diffs and roll back snapshots in one click.
- **[AI Hardware & Pin Advisor](manual/07-studio-tools-and-security.md#ai-flow-synthesizer-hardware-advisor):** Ask silicon constraint questions or synthesize flows from plain English.
- **[Flow Locking & Signed Audit Logs](manual/07-studio-tools-and-security.md#protecting-wiring-with-flow-lock-parameter-mode):** Protect factory wiring with PIN locking and tamper-evident compliance logs.

---

*Embedded Flow Studio — Engineered for bare-metal reliability, enterprise security, and industrial precision.*
