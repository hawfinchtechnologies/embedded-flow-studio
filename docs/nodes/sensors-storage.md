# Sensors, Displays & Storage Nodes

This section documents `i2c_sensor`, `oled_display`, and `spi_device`.

---

## 1. `i2c_sensor` — Multi-Sensor I²C Hub
- **Purpose:** Interfaces with common digital I²C sensors.
- **Supported Chips:** SHT31/DHT22 (Temp/Hum), BMP280/BMP388 (Pressure), MPU6050 (6-DOF IMU), VL53L0X (ToF Distance), INA219 (Voltage/Current), ADS1115 (16-bit ADC).
- **Handles:** Output: `primary` (`analog`), `secondary` (`analog`), `rawJson` (`string`).
- **Parameters:**
  - `sensorType` (string): Pre-configured sensor profile.
  - `i2cSda` (number, default 21): I²C Data GPIO.
  - `i2cScl` (number, default 22): I²C Clock GPIO.
  - `i2cAddr` (hex string, default `"0x44"`): 7-bit device address.
  - `pollIntervalMs` (number, default 500): Bus query rate.
- **Constraints:** Shared bus safety: SDA and SCL cannot be input-only pins. Auto-inlines `Wire.begin()` once.

---

## 2. `oled_display` — SSD1306 128x64 OLED Display
- **Purpose:** Renders dynamic telemetry, status text, and analog progress bars on a physical display.
- **Handles:** Input: `line1` (`string`), `line2` (`string`), `line3` (`string`), `progress` (`analog`, 0.0–1.0).
- **Parameters:**
  - `i2cAddr` (hex string, default `"0x3C"`): SSD1306 I²C address (0x3C or 0x3D).
  - `displayTitle` (string, default `"EMBEDDED STUDIO"`): Header text.
  - `flipDisplay` (boolean, default false): 180-degree screen inversion.
  - `showProgressBar` (boolean, default true): Renders bottom progress indicator.
- **Firmware Behavior:** Uses bounded frame buffer updates rate-limited to 10 FPS to prevent I²C bus saturation.

---

## 3. `spi_device` — SPI SD Card Logger
- **Purpose:** High-capacity data logger writing timestamped lines to an SD card over SPI.
- **Handles:** Input: `data` (`string`), `trigger` (`trigger`). Output: `status` (`digital`), `bytesWritten` (`analog`).
- **Parameters:**
  - `spiCsPin` (number, default 5): Chip Select GPIO.
  - `sdFileName` (string, default `"/datalog.csv"`): Log file path.
  - `maxFileSizeKb` (number, default 512): Size threshold triggering auto-rotation to `_old.csv`.
  - `prependTimestamp` (boolean, default true): Auto-prepends `[millis()]` to lines.
