# Chapter 9: Troubleshooting & Glossary

If something does not connect, check, or upload right away, look up the symptom below before changing your wiring.

---

## Common Issues & Quick Fixes

### 1. The hardware dropdown says "No Hardware" after plugging in USB
- **Why it happens:** You may be using a power-only USB cable, missing a USB serial driver, or missing port permission on Linux.
- **How to fix it:**
  1. Swap to a confirmed **USB data cable** and plug straight into your computer rather than an unpowered hub.
  2. Click **Rescan USB Ports** (circular arrow icon) in the top toolbar.
  3. On **Windows**, install the driver for your board's USB chip (**CP2102**, **CH340**, or **FT232R**).
  4. On **Linux**, run `sudo usermod -aG dialout $USER`, then log out and log back in.

### 2. Clicking Flash fails with "Port busy" or "Access denied"
- **Why it happens:** **Serial Monitor** (or another terminal program) already has the USB port open.
- **How to fix it:** Open **Serial Monitor** in the bottom drawer, click **Disconnect**, and then click **Flash** again.

### 3. ESP32 sits at "Connecting..." and times out during Flash
- **Why it happens:** Some ESP32 boards need manual button timing to enter upload mode.
- **How to fix it:**
  1. Press and hold the **BOOT** (or **IO0**) button on the board.
  2. Tap and release the **EN** (or **RESET**) button once while still holding **BOOT**.
  3. Release **BOOT** after 1 second, then click **Flash**.

### 4. Analog readings show `0` when Wi-Fi is turned on
- **Why it happens:** On ESP32 boards, `ADC2` pins share internal circuitry with the Wi-Fi radio.
- **How to fix it:** Move your **Analog Input** block to an `ADC1` pin (`GPIO 32`, `33`, `34`, `35`, `36`, or `39`) and click **Validate** to confirm the warning disappears.

### 5. Clicking Flash warns "Target Silicon not selected" or the Flash button is grayed out
- **Why it happens:** Embedded Flow Studio requires you to explicitly choose your **Target Silicon** board profile before uploading firmware, or **Validate** found one or more red errors on your canvas (or no USB board is connected).
- **How to fix it:**
  1. Choose your exact board in the **Target Silicon** dropdown at the top of the left sidebar (clicking **Flash** highlights and focuses this dropdown automatically when unselected).
  2. Confirm your USB port appears in the top hardware dropdown.
  3. Click **Validate**, resolve any block with a red `Error:` banner (such as duplicate pins or an output placed on input-only pins), and click **Flash** again.

### 6. Build fails with a missing board or library error
- **Why it happens:** `arduino-cli` is not installed yet or lacks the package for your chosen board family.
- **How to fix it:** Follow Step 2 in [Chapter 1](01-welcome-and-setup.md) to install `arduino-cli` and run `arduino-cli core install esp32:esp32 rp2040:rp2040 STMicroelectronics:stm32`. Open **Live Logs** (`ERROR` filter) to read the exact message.

### 7. The OLED display or I²C sensor shows nothing
- **Why it happens:** Incorrect `SDA`/`SCL` wiring or wrong hex address (`0x76` vs `0x77` for BMP280, `0x3C` vs `0x3D` for OLED).
- **How to fix it:** Confirm `SDA` connects to `GPIO21` and `SCL` connects to `GPIO22` on ESP32, check that the module receives `3.3 V` power, and switch the hex address on the block card.

### 8. Dashboard chart stays empty even though the board is plugged in
- **Why it happens:** **Dashboard** only plots lines formatted as JSON with numbers (such as `{"temp": 24.5}`), and **Serial Monitor** must be connected to receive USB text.
- **How to fix it:** Open **Serial Monitor**, click **Connect** at the matching baud rate (`115200`), verify JSON lines are arriving, and switch back to the **Dashboard** tab.

### 9. Cannot move or delete blocks on the canvas
- **Why it happens:** **Flow Lock (Parameter Mode)** is enabled (a yellow `Flow Locked` banner appears at the top of the canvas).
- **How to fix it:** Click **Unlock** on the yellow banner (or click the padlock icon in the top toolbar) and enter the supervisor PIN.

### 10. Wi-Fi status or IP address is missing in Serial Monitor on ESP32-S3, ESP32-C3, or ESP32-C6
- **Why it happens:** Native USB boards reset after flashing and re-enumerate their USB serial port; if your cable is plugged into the **UART** bridge connector on a dual-USB board, or **Serial Monitor** is opened after boot completes, early startup messages may not appear.
- **How to fix it:**
  1. On boards with two USB-C connectors (**USB** and **UART**), plug the cable into the native **USB** connector.
  2. Click **Rescan USB Ports** in the top toolbar and select the board's native USB port.
  3. Open **Serial Monitor** and click **Connect** at `115200 baud`. When Wi-Fi is configured, the board automatically prints its current Wi-Fi status and assigned IP address upon connecting or reconnecting.

---

## Plain-English Glossary

| Term | Meaning |
|---|---|
| **ADC (Analog-to-Digital Converter)** | A circuit inside the board that turns a smoothly varying sensor voltage (`0 V–3.3 V`) into a number. |
| **Analog Signal** | A continuous number reading, such as temperature (`24.5`), pressure (`1013`), or voltage (`2.14 V`). |
| **arduino-cli** | The free command-line tool that compiles generated `C++` board code and uploads it over USB. |
| **Baud Rate** | How fast data travels over a USB serial cable, measured in bits per second (`115200` is standard). |
| **BLE (Bluetooth Low Energy)** | Short-range, low-power wireless communication for talking to phones and nearby trackers. |
| **Boot-Strapping Pin** | A special board pin checked at power-on to decide how the chip starts; holding it wrong can prevent booting. |
| **Debounce** | Waiting a few milliseconds after a switch flips so mechanical bounce does not count as extra clicks. |
| **Deep Sleep** | Ultra-low-power mode where the board naps between sensor readings to make batteries last weeks or months. |
| **Digital Signal** | A simple two-state signal that is either **ON** (`HIGH` / `true` / `1`) or **OFF** (`LOW` / `false` / `0`). |
| **`.eflow` File** | An encrypted Embedded Flow Studio project file containing your blocks, wires, and board settings. |
| **EMA / SMA Filter** | Smoothing math that averages recent readings so brief sensor jitter does not trigger false alarms. |
| **ESP-NOW** | Fast direct wireless link between ESP boards that works without a Wi-Fi router. |
| **Flash (Uploading)** | Writing your compiled program permanently into the board's memory over USB. |
| **Flow Lock** | Supervisor PIN lock that stops wiring changes while still letting operators update approved fields like Wi-Fi. |
| **GPIO (General-Purpose I/O)** | Numbered metal pins along the edge of your board used to read sensors or control outputs. |
| **Hysteresis** | Using separate upper and lower limits (such as ON above `25°` and OFF below `20°`) to stop rapid switching. |
| **I²C Bus** | A shared two-wire sensor connection (`SDA` data and `SCL` clock) where each device has a hex address like `0x76`. |
| **JSON** | Clean text format for labeled values, such as `{"temp": 24.5, "humidity": 52}`. |
| **LoRa P2P** | Long-range, low-power radio link suited for sending short messages across fields or buildings. |
| **Modbus (RTU / TCP)** | Standard industrial messaging format used by factory power meters, sensors, and controllers. |
| **MQTT** | Lightweight publish-and-subscribe messaging system used to send board readings to servers or dashboards. |
| **OTA (Over-the-Air)** | Updating a board's program wirelessly over Wi-Fi instead of plugging in a USB cable. |
| **PWM (Pulse-Width Modulation)** | Rapidly switching a pin ON and OFF to smoothly control LED brightness or motor speed. |
| **Serial Monitor** | A live text window showing messages sent from your board over USB, plus a box to send replies back. |
| **SPI Bus** | A fast four-wire chip connection commonly used for SD memory cards and radio modules. |
| **Subflow (`.esubflow`)** | A group of blocks collapsed into one reusable block to keep large projects organized. |
| **Threshold** | A rule that checks whether a number is above, below, or equal to a target limit. |
| **Trigger** | A brief purple pulse telling another block to take a measurement, step a counter, or wake up. |
| **UART** | Two-wire (`TX` transmit, `RX` receive) serial connection used for USB adapters and serial sensors. |
