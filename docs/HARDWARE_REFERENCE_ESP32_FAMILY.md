# ESP32-S3, ESP32-C3 & ESP32-C6 Hardware Reference

This reference documents the pin safety rules, peripheral defaults, wireless capabilities, and native USB flashing details for **ESP32-S3**, **ESP32-C3**, and **ESP32-C6** boards in Embedded Flow Studio. For the original **ESP32-WROOM-32**, see the [ESP32 Hardware Reference](HARDWARE_REFERENCE_ESP32.md).

---

## 1. Board Comparison Matrix

| Specification | ESP32-S3 (`esp32s3`) | ESP32-C3 (`esp32c3`) | ESP32-C6 (`esp32c6`) |
| :--- | :--- | :--- | :--- |
| **Reference Board** | ESP32-S3-DevKitC-1 | ESP32-C3 DevKitM / SuperMini | ESP32-C6-DevKitC-1 |
| **Processor & Cores** | Dual-Core 240 MHz (Core 0 & Core 1) | Single-Core RISC-V 160 MHz (Core 0) | Single-Core RISC-V 160 MHz (Core 0) + LP Core |
| **Wireless Radios** | Wi-Fi 4, Bluetooth 5.0 (BLE), ESP-NOW | Wi-Fi 4, Bluetooth 5.0 (BLE), ESP-NOW | Wi-Fi 6 (802.11ax), Bluetooth 5.3 (BLE), IEEE 802.15.4, ESP-NOW |
| **Native USB Serial/JTAG** | Yes (`GPIO 19 / 20`) | Yes (`GPIO 18 / 19`) | Yes (`GPIO 12 / 13`) |
| **Forbidden SPI Flash Pins** | `GPIO 26 – 32` | `GPIO 12 – 17` | `GPIO 24 – 30` |
| **Octal PSRAM Caution** | `GPIO 33 – 37` (N8R8 / N16R8 modules) | None | None |
| **Strapping Pins** | `GPIO 0, 3, 45, 46` | `GPIO 2, 8, 9` | `GPIO 8, 9, 15` (`4/5` JTAG note) |
| **ADC1 (Safe with Wi-Fi)** | `GPIO 1 – 10` (12-bit) | `GPIO 0 – 4` (12-bit) | `GPIO 0 – 6` (12-bit) |
| **ADC2 (Wi-Fi Conflict)** | `GPIO 11 – 20` | `GPIO 5` | None (ADC1 only) |
| **Hardware PWM (LEDC)** | 8 channels (`0 – 7`) | 6 channels (`0 – 5`) | 6 channels (`0 – 5`) |
| **User Hardware UARTs** | `Serial1` and `Serial2` | `Serial1` only (no `Serial2`) | `Serial1` only (no `Serial2`) |
| **Deep-Sleep Wake Pins** | `GPIO 0 – 21` (RTC ext0) | `GPIO 0 – 5` (GPIO wakeup) | `GPIO 0 – 7` (GPIO wakeup) |
| **Default I2C (SDA / SCL)** | `GPIO 8` / `GPIO 9` | `GPIO 8` / `GPIO 9` | `GPIO 6` / `GPIO 7` |
| **Default SPI (SCK/MISO/MOSI/CS)** | `12 / 13 / 11 / 10` | `4 / 5 / 6 / 7` | `21 / 20 / 19 / 18` |
| **Default LoRa (CS / RST / IRQ)** | `10 / 14 / 4` | `7 / 3 / 10` | `18 / 11 / 10` |
| **Default UART / Modbus RX / TX** | `Serial2`: `18 / 17` (DE `4`) | `Serial1`: `6 / 7` (DE `10`) | `Serial1`: `22 / 23` (DE `10`) |
| **Board Core Requirement** | `esp32:esp32` (3.x recommended) | `esp32:esp32` (3.x recommended) | `esp32:esp32` **>= 3.0.0** |

---

## 2. Critical Pin Safety Rules

### A. Forbidden Internal SPI Flash Pins (Never Use)
These pins connect directly to the on-module SPI Flash memory. Assigning any block to these pins halts flash execution and causes immediate reset loops. Embedded Flow Studio blocks compilation if any flow or subflow references them:

- **ESP32-S3:** `GPIO 26, 27, 28, 29, 30, 31, 32`
- **ESP32-C3:** `GPIO 12, 13, 14, 15, 16, 17`
- **ESP32-C6:** `GPIO 24, 25, 26, 27, 28, 29, 30`

### B. Octal PSRAM Caution (ESP32-S3)
On ESP32-S3 modules equipped with Octal SPI PSRAM (such as **N8R8** and **N16R8**), `GPIO 33, 34, 35, 36, 37` are wired to external PSRAM. Driving them as general I/O corrupts memory and crashes the board. Prefer `GPIO 1–18`, `GPIO 21`, or `GPIO 38–42` instead.

### C. Native USB Serial/JTAG Pins & USB CDC On Boot
ESP32-S3, ESP32-C3, and ESP32-C6 include a built-in USB Serial/JTAG peripheral directly on silicon:

| Board | USB D- | USB D+ | Typical Host Port |
| :--- | :--- | :--- | :--- |
| **ESP32-S3** | `GPIO 19` | `GPIO 20` | `/dev/ttyACM0` (Linux), `COMx` (Windows), `/dev/cu.usbmodem*` (macOS) |
| **ESP32-C3** | `GPIO 18` | `GPIO 19` | `/dev/ttyACM0` (Linux), `COMx` (Windows), `/dev/cu.usbmodem*` (macOS) |
| **ESP32-C6** | `GPIO 12` | `GPIO 13` | `/dev/ttyACM0` (Linux), `COMx` (Windows), `/dev/cu.usbmodem*` (macOS) |

!!! warning "Preserve Native USB Pins for Flashing and Serial Monitor"
    Reassigning the native USB D-/D+ pins to external sensors, buttons, or PWM disconnects the USB serial port while your firmware runs. Embedded Flow Studio displays a warning whenever a block targets these pins.

!!! tip "Automatic USB CDC Serial Output & Wi-Fi IP Reporting"
    Embedded Flow Studio automatically enables **USB CDC On Boot** (`CDCOnBoot=cdc`) when compiling and flashing ESP32-S3, ESP32-C3, and ESP32-C6 boards so serial logs and live telemetry stream directly over the native USB port without extra configuration. On boards with two USB-C connectors labeled **USB** and **UART**, **USB CDC On Boot** sends all `Serial` output exclusively to the native **USB** connector (not the **UART** bridge connector).

    At startup, native USB boards wait up to **3 seconds** for a host USB serial connection before continuing automatically—ensuring headless or battery-powered deployments never stall. Whenever Wi-Fi is configured, clicking **Connect** (or reconnecting) in **Serial Monitor** automatically prints the board's current Wi-Fi status and assigned IP address.

### D. Strapping Pins (Boot Mode Sensitive)
Strapping pins are sampled on power-up and reset to determine boot mode and flash voltage. Avoid external pull-ups or pull-downs that hold them in the wrong state during reset:

- **ESP32-S3:** `GPIO 0` (BOOT button, hold LOW to flash), `GPIO 3` (JTAG source), `GPIO 45` (VDD_SPI flash voltage), `GPIO 46` (ROM log / boot mode).
- **ESP32-C3:** `GPIO 2` (must remain HIGH at boot), `GPIO 8` (must remain HIGH at boot), `GPIO 9` (BOOT button, LOW enters download mode).
- **ESP32-C6:** `GPIO 8` (HIGH at boot), `GPIO 9` (BOOT button), `GPIO 15` (ROM log / SDIO timing). `GPIO 4` and `GPIO 5` also serve as default JTAG lines when external debugging is active.

---

## 3. Peripheral Behavior Differences

### A. ADC1 vs. ADC2 and Wi-Fi Coexistence
All three boards provide **12-bit** analog-to-digital converters (`0–4095`, `0–3.3 V` with `11 dB` attenuation):

- **ESP32-S3:** Use **ADC1 (`GPIO 1–10`)** whenever Wi-Fi is enabled. **ADC2 (`GPIO 11–20`)** conflicts with the Wi-Fi driver and cannot sample reliably while Wi-Fi is active.
- **ESP32-C3:** Use **ADC1 (`GPIO 0–4`)** alongside Wi-Fi. **ADC2 (`GPIO 5`)** conflicts with Wi-Fi.
- **ESP32-C6:** Features **ADC1 only (`GPIO 0–6`)**. Because there is no ADC2 controller, every supported analog pin on ESP32-C6 works cleanly alongside Wi-Fi 6.

### B. Dual-Core vs. Single-Core Background Tasks
- **ESP32-S3** is **dual-core** and supports pinning `rtos_task` blocks to **Core 0** or **Core 1** (default Core 1 for user loops, keeping Core 0 free for Wi-Fi and Bluetooth).
- **ESP32-C3** and **ESP32-C6** are **single-core RISC-V** processors. All `rtos_task` blocks run on **Core 0** using preemptive scheduling. Embedded Flow Studio automatically locks Core Affinity to **Core 0** on C3 and C6 and flags stale Core 1 assignments with a one-click fix when switching boards.

### C. Hardware UART Ports (`Serial1` vs. `Serial2`)
- **ESP32-S3** provides two user hardware UARTs (`Serial1` and `Serial2`) in addition to the console UART (`Serial0` on `GPIO 43/44`). Default `uart_node` and `modbus_rtu` wiring uses `Serial2` (`RX=18, TX=17`).
- **ESP32-C3** and **ESP32-C6** provide **one** user hardware UART (`Serial1`) alongside `Serial0`. There is no `Serial2` peripheral on C3 or C6. Embedded Flow Studio routes both `uart_node` and `modbus_rtu` to `Serial1` with explicit pin mapping (`C3`: `RX=6, TX=7`; `C6`: `RX=22, TX=23`) and rejects `UART Port 2` during validation.

### D. Deep-Sleep External Wakeup
- **ESP32-S3** supports RTC external wakeup (`ext0`) on **`GPIO 0–21`**.
- **ESP32-C3** (`GPIO 0–5`) and **ESP32-C6** (`GPIO 0–7`) use low-power GPIO deep-sleep wakeup (`esp_deep_sleep_enable_gpio_wakeup`) instead of classic `ext0`. Embedded Flow Studio automatically emits the correct wakeup API and restricts the wake-pin selector to each board's valid range.

### E. Hardware PWM (LEDC) Channels
- **ESP32-S3:** Up to **8** independent LEDC channels (`0–7`).
- **ESP32-C3 & ESP32-C6:** Up to **6** independent LEDC channels (`0–5`).
- The built-in validator flags any flow that exceeds the selected board's channel limit before compilation.

### F. Wireless Standards (Wi-Fi 6, BLE 5, IEEE 802.15.4)
- **ESP32-S3 & ESP32-C3:** Support 2.4 GHz Wi-Fi 4 (`802.11 b/g/n`), **Bluetooth 5.0 LE** (GATT server via `ble_notify`), and **ESP-NOW** peer-to-peer messaging.
- **ESP32-C6:** Adds **Wi-Fi 6 (`802.11ax`)** Target Wake Time efficiency for crowded networks, **Bluetooth 5.3 LE**, and an onboard **IEEE 802.15.4** radio supporting Thread and Zigbee ecosystems. All Wi-Fi, MQTT, Mutual-TLS MQTT, HTTP Web Server, OTA, BLE GATT, and ESP-NOW blocks work out of the box when using `esp32:esp32` core **3.0.0 or newer**.

---

## 4. Recommended Safe I/O Pins

### ESP32-S3 Safe Pin Summary

| Pin(s) | Default Studio Role | Capabilities & Notes |
| :--- | :--- | :--- |
| **GPIO 1 – 3** | Analog In (`adc_in` default `1`) | Safe 12-bit ADC1 (Wi-Fi safe), Digital I/O, PWM, RTC Wake (`GPIO 3` is JTAG strap) |
| **GPIO 4** | Digital Input / Modbus DE / LoRa IRQ | Safe ADC1, Digital I/O, PWM, RTC Wake |
| **GPIO 5 – 7** | Digital Output / PWM (`default 5`) | Safe ADC1, Digital I/O, PWM, RTC Wake |
| **GPIO 8 / 9** | I2C Bus (`SDA=8, SCL=9`) | Safe ADC1, default I2C sensors & OLED |
| **GPIO 10 – 13** | FSPI Bus (`CS=10, MOSI=11, SCK=12, MISO=13`) | Hardware SPI, SD Card, LoRa CS (`10`); `11–13` are ADC2 |
| **GPIO 14 – 18** | LoRa RST (`14`), UART2 (`TX=17, RX=18`) | Safe Digital I/O, PWM, RTC Wake (ADC2 — avoid analog with Wi-Fi) |
| **GPIO 21, 38 – 42** | General Digital I/O | Safe Digital I/O and PWM; free of Octal PSRAM and USB conflicts |

### ESP32-C3 Safe Pin Summary

| Pin(s) | Default Studio Role | Capabilities & Notes |
| :--- | :--- | :--- |
| **GPIO 0, 1, 3** | ADC1 (`default 1`), Digital In (`3`), LoRa RST (`3`) | Safe 12-bit ADC1 (Wi-Fi safe), Digital I/O, PWM, Deep-Sleep Wake |
| **GPIO 4 / 5** | FSPI (`SCK=4, MISO=5`) | Digital I/O, PWM, Deep-Sleep Wake (`GPIO 4` ADC1; `GPIO 5` ADC2) |
| **GPIO 6 / 7** | UART1 / Modbus (`RX=6, TX=7`), FSPI (`MOSI=6, CS=7`) | Safe Digital I/O, PWM, LoRa CS (`7`); avoid sharing SPI and UART1 |
| **GPIO 8 / 9** | I2C Bus (`SDA=8, SCL=9`) | Default I2C sensors & OLED (strapping pins — keep HIGH at boot) |
| **GPIO 10** | Digital Output / PWM / LoRa IRQ / Modbus DE | Non-strapping safe output and interrupt pin |

### ESP32-C6 Safe Pin Summary

| Pin(s) | Default Studio Role | Capabilities & Notes |
| :--- | :--- | :--- |
| **GPIO 0 – 5** | ADC1 (`default 1`), Digital In (`2`) | Safe 12-bit ADC1 (Wi-Fi 6 safe), Digital I/O, PWM, Deep-Sleep Wake |
| **GPIO 6 / 7** | I2C Bus (`SDA=6, SCL=7`) | Safe ADC1 (`6`), Deep-Sleep Wake (`6, 7`), default I2C bus |
| **GPIO 10 / 11** | Digital Output / PWM / LoRa (`IRQ=10, RST=11`) | Safe non-strapping Digital I/O and PWM |
| **GPIO 18 – 21** | FSPI Bus (`CS=18, MOSI=19, MISO=20, SCK=21`) | Safe Digital I/O, SPI SD Card, and LoRa CS (`18`) |
| **GPIO 22 / 23** | UART1 / Modbus (`RX=22, TX=23`) | Safe Digital I/O and hardware `Serial1` |

---

## 5. Toolchain Setup & Flashing Tips

1. **Automatic Core Setup:** When you click **Flash**, Embedded Flow Studio checks whether `esp32:esp32` is installed and installs it automatically if missing. For **ESP32-C6**, verify your installed core is **3.0.0 or newer**:
   ```bash
   arduino-cli core update-index
   arduino-cli core upgrade esp32:esp32
   ```
2. **USB Drivers:** Native USB (`303a:1001`) works without third-party drivers on Windows 10/11, macOS, and Linux (ensure your Linux user belongs to `dialout`). Boards with a dedicated UART bridge typically use **CP2102N**, **CH343**, or **CH9102**.
3. **Recovery Download Mode:** If a sketch reassigns the native USB pins or enters continuous deep sleep, hold **BOOT**, press and release **RESET**, then release **BOOT** before clicking **Flash**.
