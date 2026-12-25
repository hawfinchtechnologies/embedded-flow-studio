# ESP8266 Hardware Reference (NodeMCU / Wemos D1 Mini)

This reference documents the pinout mapping, electrical limits, peripheral behavior, and flashing setup for **ESP8266** boards (NodeMCU v2 / ESP-12E and Wemos D1 Mini) in Embedded Flow Studio.

---

## 1. Board Overview & Block Compatibility

The ESP8266 is a single-core **80/160 MHz** Wi-Fi microcontroller with integrated 2.4 GHz networking, **ESP-NOW** peer-to-peer messaging, **BearSSL TLS**, and a compact footprint well suited for low-cost sensor nodes and smart relays.

- **Supported Blocks (33 of 35):** All Digital/Analog I/O, I2C sensors, SSD1306 OLED displays, SPI SD card logging, LoRa P2P, SoftwareSerial UART & Modbus RTU, Modbus TCP, Wi-Fi, MQTT, Mutual-TLS MQTT (BearSSL + NTP), ESP-NOW, HTTP Web Server + mDNS, ArduinoOTA / HTTP(S) OTA, Deep Sleep, System Diagnostics, Timing, Signal Filtering, Logic, and Subflows work natively.
- **ESP32-Family-Only Blocks (2 of 35):** **BLE GATT Notify** (`ble_notify`) and **FreeRTOS Task** (`rtos_task`) require hardware Bluetooth Low Energy and FreeRTOS multitasking available only on ESP32, ESP32-S3, ESP32-C3, and ESP32-C6 boards. Both blocks display an **ESP32 Family Only** badge in the palette when ESP8266 is selected and are flagged cleanly by the validator.

---

## 2. NodeMCU / D1 Mini Pin Safety Matrix (`D0 – D8`, `A0`)

Many ESP8266 boards print **`D0–D8`** labels on the silkscreen while firmware uses the underlying **GPIO** numbers. Always enter the **GPIO number** (or `17` for `A0`) in Embedded Flow Studio blocks:

| Silkscreen | GPIO | Default Studio Use | Safe I/O | Notes & Boot Rules |
| :--- | :---: | :--- | :---: | :--- |
| **D0** | `GPIO 16` | Deep-Sleep Wake (`-> RST`) | Restricted | **No PWM, no interrupts, no `INPUT_PULLUP`.** Only supports `INPUT`, `INPUT_PULLDOWN_16`, and `OUTPUT`. Pulled HIGH briefly at boot. |
| **D1** | `GPIO 5` | I2C `SCL` / LoRa `RST` | Yes | Safest general-purpose I/O and PWM pin. No boot restrictions. |
| **D2** | `GPIO 4` | I2C `SDA` / LoRa `IRQ` / Modbus `DE` | Yes | Safest general-purpose I/O and PWM pin. No boot restrictions. |
| **D3** | `GPIO 0` | Strapping (`FLASH` button) | Caution | Boot fails if pulled **LOW** during power-on/reset. Safe after boot. |
| **D4** | `GPIO 2` | Onboard LED (Active-LOW) | Caution | Must stay **HIGH** at boot; outputs boot debug chatter. Onboard LED lights when driven `LOW`. |
| **D5** | `GPIO 14` | Fixed HSPI `SCK` / Default PWM | Yes | Safe I/O and Software PWM when SPI is unused. |
| **D6** | `GPIO 12` | Fixed HSPI `MISO` / SoftwareSerial `RX` | Yes | Safe I/O and Software PWM when SPI is unused. |
| **D7** | `GPIO 13` | Fixed HSPI `MOSI` / SoftwareSerial `TX` | Yes | Safe I/O and Software PWM when SPI is unused. |
| **D8** | `GPIO 15` | Fixed HSPI `CS` / LoRa `CS` | Caution | Boot fails if pulled **HIGH** at reset (board has built-in pull-down). |
| **RX** | `GPIO 3` | USB Serial `RX` | Avoid | Connected to USB-UART bridge; using as GPIO breaks Serial Monitor receive. |
| **TX** | `GPIO 1` | USB Serial `TX` | Avoid | Connected to USB-UART bridge; HIGH at boot; breaks Serial Monitor output. |
| **A0** | `Pin 17` | Analog Input (`adc_in`) | Analog Only | Single **10-bit** input (`0–1023`). Cannot be used for digital I/O or PWM. |

---

## 3. Critical Hardware Rules

### A. Forbidden SPI Flash Pins (`GPIO 6 – 11`)
`GPIO 6, 7, 8, 9, 10, and 11` are hardwired to the external SPI Flash chip on every ESP-12E/12F module. Configuring any of these pins immediately crashes the processor with a watchdog reset. Embedded Flow Studio blocks compilation if any flow or subflow targets `GPIO 6–11`.

### B. Strapping Pins (`GPIO 0`, `GPIO 2`, `GPIO 15`)
For normal firmware boot from flash, the silicon samples three pins at reset:
- **`GPIO 0 (D3)`:** Must be **HIGH** (floating or pulled up). Pulling LOW enters serial flashing mode.
- **`GPIO 2 (D4)`:** Must be **HIGH** at boot. Avoid connecting heavy loads that pull it LOW on power-up.
- **`GPIO 15 (D8)`:** Must be **LOW** at boot. NodeMCU and D1 Mini boards include an onboard pull-down resistor; do not attach a strong external pull-up.

### C. Special Rules for `GPIO 16 (D0)`
`GPIO 16` belongs to the RTC power domain rather than the main GPIO matrix:
- **Deep-Sleep Wake:** Connect a jumper wire (or `470 ohm` resistor for safer reflashing) from **`GPIO 16 (D0)` to `RST`** so the RTC timer can reset and wake the chip after sleep.
- **No PWM & No Interrupts:** `GPIO 16` cannot generate PWM outputs or attach hardware interrupts (for example, LoRa `IRQ` pins).
- **Pull-Down Only:** `GPIO 16` has an internal pull-down (`INPUT_PULLDOWN_16`) and **no** internal pull-up resistor.

### D. Single 10-Bit Analog Input (`A0` / Pin `17`)
- The ESP8266 has **one** analog channel (`A0`, represented as pin `17`) with **10-bit resolution (`0 – 1023`)**.
- **Voltage Range Caution:**
  - **Bare ESP-12E / ESP-12F modules:** `0 – 1.0 V` maximum. Exceeding `1.0 V` damages the ADC pin.
  - **NodeMCU v2 & Wemos D1 Mini boards:** Include an onboard `220k / 100k` resistor divider on `A0` that scales inputs to **`0 – 3.3 V`** (`0–3.2 V` nominal).
- The Studio simulator and generated firmware scale `A0` automatically using `1023.0` full-scale counts.

---

## 4. Peripheral & Protocol Behavior

### A. I2C and Fixed Hardware SPI (HSPI)
- **I2C (`Wire`):** Software-routable to most safe pins; defaults to **`SDA = GPIO 4 (D2)`** and **`SCL = GPIO 5 (D1)`**. Multiple I2C sensors and an SSD1306 OLED can share the same bus.
- **Fixed Hardware SPI (HSPI):** Unlike ESP32 boards, ESP8266 hardware SPI pins are fixed in silicon:
  - `SCK = GPIO 14 (D5)`, `MISO = GPIO 12 (D6)`, `MOSI = GPIO 13 (D7)`, default `CS = GPIO 15 (D8)`.
  - When using an **SPI SD Card** or **LoRa P2P** block, do not assign `GPIO 12, 13, or 14` to SoftwareSerial or general GPIO. Default LoRa wiring is **`CS = 15 (D8)`**, **`RST = 5 (D1)`**, **`IRQ = 4 (D2)`**.

### B. SoftwareSerial UART & Modbus RTU
Because hardware `UART0` (`GPIO 1/3`) drives the USB bridge and `UART1` (`GPIO 2`) is transmit-only, `uart_node` and `modbus_rtu` use **SoftwareSerial**:
- **Default Pins:** `RX = GPIO 12 (D6)`, `TX = GPIO 13 (D7)`, RS485 `DE = GPIO 4 (D2)`.
- **Recommended Baud Rate:** Keep SoftwareSerial at **`<= 115200` baud** (`9600` or `19200` is ideal for RS485 Modbus RTU). Higher rates can drop frames during Wi-Fi interrupts.

### C. Software PWM
- Supported on safe digital outputs (`GPIO 0, 2, 4, 5, 12, 13, 14, 15`); blocked on `GPIO 16` and `A0`.
- **Frequency Range:** `100 Hz – 40,000 Hz`.
- **Shared Global Timer:** All PWM outputs on ESP8266 share one global frequency and resolution setting. If multiple `pwm_out` blocks request different frequencies, the validator warns you so you can align them.

### D. Deep Sleep & Power Management
- **Maximum Cycle Duration:** Approximately **3.5 hours (`~12,600` seconds)** per sleep cycle (`ESP.deepSleepMax()`). The validator warns if a single interval exceeds `12,600 s`.
- **Wakeup Wiring:** Arbitrary GPIO wakeup pins are not supported in hardware; connect **`GPIO 16 (D0)` to `RST`** for timer wakeup, or pulse `RST` LOW externally.

### E. TLS Security & Memory Budget (BearSSL)
- **Mutual-TLS MQTT (`mqtt_tls`)** uses **BearSSL** with pinned Root CA verification, automatic **NTP clock synchronization** for X.509 certificate validity checks, and compact **`1024`-byte TLS buffers** to preserve the ESP8266's ~40 KB free RAM budget.
- Keep flows to **one** TLS connection block (`mqtt_tls`) per ESP8266 board to prevent out-of-memory resets.
- **HTTPS OTA Updates (`ota_update`)** support pinned Root CA verification over BearSSL; ArduinoOTA defaults to port **`8266`**.
- **System Diagnostics (`proc_stats`)** reports free heap, CPU frequency, chip ID, and uptime. Because ESP8266 has no internal silicon temperature sensor, the CPU temperature metric is omitted automatically.

---

## 5. Board Manager Setup & Boot Log Tips

### Installing the ESP8266 Board Core
Embedded Flow Studio automatically installs `esp8266:esp8266` when you flash an ESP8266 flow for the first time. To pre-install it manually (for example, on an offline workstation or build runner):

```bash
arduino-cli config add board_manager.additional_urls \
  https://arduino.esp8266.com/stable/package_esp8266com_index.json
arduino-cli core update-index
arduino-cli core install esp8266:esp8266
```

### Troubleshooting Tips
- **`74880` Baud Boot Logs:** During the first milliseconds after reset, the ESP8266 ROM bootloader prints reset causes and boot mode flags at **`74880` baud** before switching to `115200` baud for your application logs. If you see garbled characters right after pressing reset, temporarily switch the Serial Monitor to `74880` baud to inspect the ROM message.
- **Upload Speed:** `115200` baud is the most reliable default across all USB cables and CH340/CP2102 bridges. Use `460800` or `921600` only on short shielded data cables.
- **Flashing Failure with `GPIO 16 -> RST` Connected:** Disconnect the `D0 -> RST` jumper while flashing if automatic USB reset fails, or use a `470 ohm` resistor in series instead of a direct wire.
