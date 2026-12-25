# ESP32 Hardware Reference & Pin Safety Matrix

This reference documents the hardware characteristics, pin constraints, and silicon invariants for ESP32 family chips supported by Embedded Flow Studio.

---

## 1. Pin Safety Matrix

### A. Critical Invariant: Flash & PSRAM Pins (Never Use in Flows)
The following GPIOs are physically connected to internal SPI Flash and PSRAM memory. Accessing or configuring these pins as general GPIO will seize the memory bus and trigger an immediate **Hardware Watchdog Panic (`rst:0x8 (TG1WDT_SYS_RESET)`)**:

| GPIO | Modules Affected | Function | Rule |
| :--- | :--- | :--- | :--- |
| **GPIO 6 – 11** | All ESP32 variants | Integrated SPI Flash bus (CLK, MISO, MOSI, HD, WP, CS) | **STRICTLY FORBIDDEN** |
| **GPIO 16 & 17**| **ESP32-PICO-D4, PICO-V3, ESP32-WROVER** | Embedded Flash / PSRAM chip select & clock lines | **STRICTLY FORBIDDEN** on PICO/WROVER |

!!! danger "Reserved Flash & PSRAM Pins"
    On ESP32-PICO-V3-02 modules, configuring `GPIO 16` as a digital output immediately halts instruction fetches from flash and triggers a bootloop. Embedded Flow Studio defaults digital outputs to **GPIO 2**.

---

### B. Input-Only GPIOs (No Output, No Internal Pull-Up/Pull-Down)
The following GPIOs are wired strictly to input buffers without output drivers:
- **GPIO 34, 35, 36 (VP), 39 (VN)** (and 37, 38 on certain packages)
- **Rules**:
  - Cannot be used with `OUTPUT`, `pwm_out`, or `INPUT_PULLUP` / `INPUT_PULLDOWN`.
  - Ideal for analog sensors (ADC1), buttons with external pull-ups, or pulse counters.

---

### C. Strapping Pins (Boot-Time Voltage Sensitive)
These pins sample their logical state at power-on / reset to determine the boot mode:
- **GPIO 0**: LOW = UART Download Mode (flashing), HIGH = SPI Boot (normal execution).
- **GPIO 2**: Must be LOW or floating during flashing boot. Often wired to on-board LED. Safe for general I/O after boot.
- **GPIO 5**: High during boot (SDIO slave / timing).
- **GPIO 12**: Flash voltage strapping (MTDI). If pulled HIGH externally at boot on 3.3V flash modules, chip may brown-out.
- **GPIO 15**: Silent boot / UART debug output suppression.

---

### D. ADC Wi-Fi Conflict
- **ADC1 (Safe with Wi-Fi)**: GPIO 32, 33, 34, 35, 36, 39. Can be read simultaneously while Wi-Fi is active.
- **ADC2 (Blocked by Wi-Fi)**: GPIO 0, 2, 4, 12, 13, 14, 15, 25, 26, 27. When Wi-Fi is active, the Wi-Fi driver claims the ADC2 SAR controller; analog reads on ADC2 will fail or return noise.

---

### E. RTC-Capable GPIOs (Deep Sleep External Wakeup)
Only RTC-enabled GPIOs remain powered in the RTC domain during Deep Sleep (`~10µA`):
- **RTC Wakeup GPIOs**: `GPIO 0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39`.
- Non-RTC pins (e.g. GPIO 18, 19, 21, 22, 23) are flagged by the built-in hardware validator when assigned to `deep_sleep` wakeup triggers.

---

### F. LEDC Hardware PWM Channels
- **Channels**: 16 independent PWM channels (0–15) divided into high-speed and low-speed groups.
- **Resolution**: 1 to 16 bits (default: 8-bit, 0–255).
- **Frequency Bounds**: Hardware frequency must satisfy $f < 80\,\text{MHz} / 2^{\text{res}}$.
  - Common presets: **50 Hz** (Servo), **1 kHz** (LED Dimming), **5 kHz** (DC Motor), **20 kHz** (Ultrasonic / Silent).
- **Pin Assignment**: Any output-capable GPIO can be routed through the GPIO Matrix to a LEDC channel.

---

### G. Recommended Safe I/O Pins

| Pin | Default Studio Use | Capabilities |
| :--- | :--- | :--- |
| **GPIO 2** | Digital Output (Onboard LED) | Safe Output / PWM / Safe boot |
| **GPIO 4** | General Digital I/O | Safe Output / Input / PWM / ADC2 (no Wi-Fi) |
| **GPIO 18** | SPI SCK | Digital I/O / Hardware VSPI Clock / PWM |
| **GPIO 19** | SPI MISO | Digital I/O / Hardware VSPI MISO / PWM |
| **GPIO 21** | I2C SDA | Default Wire / I2C Data bus / PWM |
| **GPIO 22** | I2C SCL | Default Wire / I2C Clock bus / PWM |
| **GPIO 23** | SPI MOSI | Digital I/O / Hardware VSPI MOSI / PWM |
| **GPIO 25** | DAC1 / Digital | True Analog DAC Output 1 / Digital I/O |
| **GPIO 26** | DAC2 / Digital | True Analog DAC Output 2 / Digital I/O |
| **GPIO 27** | General Digital I/O | Safe Output / Input / PWM |
| **GPIO 32** | Analog In 1 | Safe ADC1 Channel 4 (Works with Wi-Fi) |
| **GPIO 33** | Analog In 2 | Safe ADC1 Channel 5 (Works with Wi-Fi) |
| **GPIO 34** | Analog In 3 | Input Only / Safe ADC1 Channel 6 |
| **GPIO 35** | Analog In 4 | Input Only / Safe ADC1 Channel 7 |

---

## 2. Silicon Telemetry & Diagnostics

The ESP32 features internal hardware telemetry that does not require external sensors:

```cpp
// Internal Silicon Temperature (°C)
float siliconTemp = temperatureRead();

// Free Heap Memory (Bytes)
uint32_t freeHeap = ESP.getFreeHeap();

// CPU Operating Frequency (MHz)
uint32_t cpuFreq = ESP.getCpuFreqMHz();

// Silicon Uptime (Milliseconds)
uint64_t uptimeMs = esp_timer_get_time() / 1000ULL;
```

---

## 3. Upload & Serial Stability

- **Baud Rate**: Always use **115200 baud** when flashing ESP32-PICO or WCH CH9102-based boards. Higher speeds (921600) suffer from line reflections on certain USB cables.
- **macOS Serial Devices**: Always open `/dev/cu.*` instead of `/dev/tty.*` to avoid DCD carrier wait deadlocks.
