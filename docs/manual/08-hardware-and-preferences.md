# Chapter 8: Boards, Safe Pins & Preferences

Use this chapter as your quick reference for safe wiring pins on every supported board, configuring Studio Preferences, and automating checks from the command line.

---

## ESP32-WROOM-32 Safe-Pin Quick Chart

Not every pin on an ESP32 behaves the same way. Check this guide before soldering or plugging in jumper wires:

<svg viewBox="0 0 760 220" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ESP32 Safe-Pin Quick Chart">
  <rect x="1" y="1" width="758" height="218" rx="14" fill="#F5F5F7" stroke="#E5E5EA" stroke-width="1.5"/>
  <rect x="20" y="18" width="350" height="86" rx="10" fill="#FFFFFF" stroke="#16A34A" stroke-width="1.4"/>
  <text x="36" y="42" font-family="sans-serif" font-size="13" font-weight="700" fill="#15803D">Best All-Purpose Pins</text>
  <text x="36" y="62" font-family="monospace" font-size="11.5" font-weight="700" fill="#1D1D1F">GPIO 4, 13, 14, 18, 19, 23, 25, 26, 27, 32, 33</text>
  <text x="36" y="84" font-family="sans-serif" font-size="11" fill="#515154">Safe for buttons, relays, motors (PWM), and SPI.</text>
  <rect x="390" y="18" width="350" height="86" rx="10" fill="#FFFFFF" stroke="#0969DA" stroke-width="1.4"/>
  <text x="406" y="42" font-family="sans-serif" font-size="13" font-weight="700" fill="#0969DA">Wi-Fi-Safe Analog &amp; Two-Wire Sensor Pins</text>
  <text x="406" y="62" font-family="monospace" font-size="11.5" font-weight="700" fill="#1D1D1F">ADC1: 32–39 · I²C: SDA 21, SCL 22 · LED: 2</text>
  <text x="406" y="84" font-family="sans-serif" font-size="11" fill="#515154">Always pick ADC1 (32–39) whenever Wi-Fi is active.</text>
  <rect x="20" y="116" width="350" height="86" rx="10" fill="#FFFFFF" stroke="#D97706" stroke-width="1.4"/>
  <text x="36" y="140" font-family="sans-serif" font-size="13" font-weight="700" fill="#B45309">Input-Only Pins (No Outputs)</text>
  <text x="36" y="160" font-family="monospace" font-size="11.5" font-weight="700" fill="#1D1D1F">GPIO 34, 35, 36 (VP), 39 (VN)</text>
  <text x="36" y="182" font-family="sans-serif" font-size="11" fill="#515154">Great for sensors; cannot drive LEDs or relays.</text>
  <rect x="390" y="116" width="350" height="86" rx="10" fill="#FFFFFF" stroke="#DC2626" stroke-width="1.4"/>
  <text x="406" y="140" font-family="sans-serif" font-size="13" font-weight="700" fill="#B91C1C">Boot-Sensitive &amp; Reserved Pins</text>
  <text x="406" y="160" font-family="monospace" font-size="11.5" font-weight="700" fill="#1D1D1F">Strap: 0, 2, 5, 12, 15 · Memory: 16, 17</text>
  <text x="406" y="182" font-family="sans-serif" font-size="11" fill="#515154">Do not pull GPIO 12 HIGH on boot; 16/17 may be reserved.</text>
</svg>

---

## Pin Highlights by Board Family

For complete per-pin tables, strapping notes, and peripheral defaults, see the dedicated hardware guides: [ESP32 Hardware Reference](../HARDWARE_REFERENCE_ESP32.md), [ESP32-S3 / C3 / C6 Hardware Reference](../HARDWARE_REFERENCE_ESP32_FAMILY.md), and [ESP8266 Hardware Reference](../HARDWARE_REFERENCE_ESP8266.md).

| Board | Default Output / LED | Analog Voltage Pins | Two-Wire I²C Pins | Special Rule |
|---|---|---|---|---|
| **ESP32-WROOM-32** | `GPIO2` | `GPIO 32–39` (`ADC1`, 12-bit) | `GPIO21` (SDA), `GPIO22` (SCL) | Never use flash `6–11`; avoid `ADC2` (`0,2,4,12–15,25–27`) with Wi-Fi. |
| **ESP32-S3-DevKitC-1** | `GPIO5` | `GPIO 1–10` (`ADC1`, 12-bit) | `GPIO8` (SDA), `GPIO9` (SCL) | Never use flash `26–32`; avoid USB `19/20` and Octal PSRAM `33–37`. |
| **ESP32-C3 (DevKitM / SuperMini)** | `GPIO10` | `GPIO 0–4` (`ADC1`, 12-bit) | `GPIO8` (SDA), `GPIO9` (SCL) | Never use flash `12–17`; avoid USB `18/19`; Core 0 & `Serial1` only. |
| **ESP32-C6-DevKitC-1** | `GPIO10` | `GPIO 0–6` (`ADC1` only, 12-bit) | `GPIO6` (SDA), `GPIO7` (SCL) | Never use flash `24–30`; avoid USB `12/13`; Core 0 & `Serial1` only. |
| **ESP8266 (NodeMCU / D1 Mini)** | `GPIO2` (`D4`, LOW = lit) | `A0` (`Pin 17`, 10-bit) | `GPIO4` (`D2`), `GPIO5` (`D1`) | Never use flash `6–11`; `GPIO16 (D0) -> RST` for deep sleep (no PWM/IRQ). |
| **Raspberry Pi Pico (RP2040)** | `GP25` | `GP26`, `GP27`, `GP28` | `GP0/GP1`, `GP2/GP3`, `GP26/GP27` | Supports hardware pulse output (PWM) across `GP0–GP28`. |
| **STM32F401 (BlackPill)** | `PC13` (ON when LOW) | `PA0`, `PA1`, `PA2`, `PA3` | `PB7` (SDA), `PB6` (SCL) | `PC13` onboard LED works inverted (LOW = lit). |

---

## Studio Preferences

Click the gear icon (**Studio Settings**) in the top-right toolbar to configure default settings across four tabs.

![Studio Preferences window in Light mode](images/settings-light.png)

*Studio Preferences gives you four organized tabs for USB, board defaults, MQTT, and display settings.*

| Tab | Setting | Default | What It Controls |
|---|---|---|---|
| **Serial & USB** | **Default Flashing Baud Rate** | `115200 bps` | Upload speed (`9600` up to `2000000 bps`). Choose `921600` for faster uploads on clean cables. |
| **Serial & USB** | **Serial Timeout (Milliseconds)** | `1000 ms` | How long the app waits for a board response over USB. |
| **Serial & USB** | **DTR/RTS Reset Pulse** | Checked (`ON`) | Automatically puts supported boards into upload mode when flashing starts. |
| **Target Defaults** | **Default MCU Family** | `ESP32 Family` | Board selected when opening a new blank project (`ESP32`, `ESP32-S3`, `ESP32-C3`, `ESP32-C6`, `ESP8266`, `RP2040`, or `STM32`). |
| **Target Defaults** | **Flash Mode** / **Flash Frequency** | `DIO` / `40 MHz` | Memory transfer mode (`DIO`, `QIO`, `DOUT`, `QOUT`) and speed (`40 MHz` / `80 MHz`). |
| **Network & MQTT** | **Default MQTT Broker Host** | `broker.emqx.io` | Pre-filled broker address for new MQTT blocks. |
| **Network & MQTT** | **Port** / **Keep-Alive (Seconds)** | `1883` / `60 s` | Default broker port and heartbeat interval. |
| **System & Logs** | **Color Theme** | `Precision Dark Studio` | Switches between **Precision Dark Studio** and **Daylight Light Studio**. |
| **System & Logs** | **Logging Verbosity Level** | `INFO` | Controls detail shown in **Live Logs** (`TRACE`, `DEBUG`, `INFO`, `WARN`, `ERROR`). |
| **System & Logs** | **Log Retention Period (Days)** | `14` | Number of days historical studio log files are kept on disk. |

---

## Command-Line Automation (Headless CLI)

You can run Embedded Flow Studio directly from a terminal or automated build server without opening a window.

| Flag | Argument | What It Does |
|---|---|---|
| `--flow` | `<path>` | Path to an `.eflow` or `.json` flow file. |
| `--target` | `<mcu>` | Override board target (`esp32`, `esp32s3`, `esp32c3`, `esp32c6`, `esp8266`, `rp2040`, or `stm32f401`). |
| `--validate-only` | None | Check pins and wiring rules without compiling (`0` = pass, `1` = fail). |
| `--export-cpp` | `<file>` | Write the generated `C++` program to a file. |
| `--flash` | None | Compile via `arduino-cli` and upload to a connected board. |
| `--port` / `--baud` | `<port>` / `<rate>` | USB serial port and upload speed (default `115200`). |
| `--output-format` | `text` or `json` | Format printed results for human reading or scripts. |
| `--audit-verify` | None | Verify that every entry in the audit journal is untampered. |
| `--audit-export` | `<file>` | Copy the signed audit journal to a file path. |
| `-h` / `--help` | None | Print built-in command help and exit. |

**Exit codes:** `0` = succeeded · `1` = invalid flag, missing file, or flow validation error · `2` = file write, compiler, or USB hardware failure.

```bash
# Check a saved flow in an automated build pipeline
embedded-studio --flow ./pump.eflow --target esp32s3 --validate-only --output-format json

# Export C++ board code for ESP8266 without opening the desktop window
embedded-studio --flow ./pump.eflow --target esp8266 --export-cpp ./build/pump.ino

# Compile, upload to an ESP32-C6 over native USB, and verify the signed audit log
embedded-studio --flow ./pump.eflow --target esp32c6 --port /dev/ttyACM0 --baud 921600 --flash
embedded-studio --audit-verify --output-format json
```
