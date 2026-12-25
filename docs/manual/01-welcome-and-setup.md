# Chapter 1: Welcome & Setup

Embedded Flow Studio helps you turn real-world sensors, buttons, screens, and relays into working electronics projects. Instead of typing long code files by hand, you place visual blocks on a workspace, draw wires between them, test how the logic behaves on screen, and upload the finished program to your hardware board over a single USB cable.

## Supported Hardware Boards

Embedded Flow Studio supports seven microcontroller boards across the Espressif, RP2040, and STM32 families. Switch targets at any time using **Target Silicon** in the toolbar.

| Board Name | Best For | Wireless Built In | Analog Voltage Pins | Notes |
|---|---|---|---|---|
| **ESP32-WROOM-32** | Wi-Fi dashboards, Bluetooth sensors, smart home, and remote monitoring | Wi-Fi 4, BLE 4.2, ESP-NOW | `GPIO 32–39` (12-bit, ADC1) | Avoid `GPIO 6–11` (flash); `GPIO 34–39` are input-only |
| **ESP32-S3-DevKitC-1** | Dual-core edge hubs, native USB logging, rich GPIO projects | Wi-Fi 4, BLE 5.0, ESP-NOW | `GPIO 1–10` (12-bit, ADC1) | Native USB on `GPIO 19/20`; avoid flash `26–32` and Octal PSRAM `33–37` |
| **ESP32-C3 (DevKitM / SuperMini)** | Compact low-power sensors and battery nodes | Wi-Fi 4, BLE 5.0, ESP-NOW | `GPIO 0–4` (12-bit, ADC1) | Single-core (Core 0), `Serial1` only; avoid flash `12–17` and USB `18/19` |
| **ESP32-C6-DevKitC-1** | Wi-Fi 6 telemetry, BLE 5.3, and Thread/Zigbee-ready edge devices | Wi-Fi 6, BLE 5.3, IEEE 802.15.4, ESP-NOW | `GPIO 0–6` (12-bit, ADC1 only) | Single-core (Core 0), `Serial1` only; requires `esp32:esp32 >= 3.0.0` |
| **ESP8266 (NodeMCU / D1 Mini)** | Cost-effective Wi-Fi sensors, smart switches, and BearSSL MQTT nodes | Wi-Fi 4, ESP-NOW | `A0` (`Pin 17`, 10-bit) | Avoid flash `6–11`; `GPIO 16 -> RST` for deep sleep; BLE & RTOS blocks require ESP32 |
| **Raspberry Pi Pico (RP2040)** | Fast motor control, counters, button panels, and wired sensors | None built in | `GP26`, `GP27`, `GP28` | Built-in green LED is on `GP25`; supports 3.3 V logic only |
| **STM32F401 (BlackPill)** | Industrial timers, motor controllers, and 5 V sensor inputs | None built in | `PA0`, `PA1`, `PA2`, `PA3` | Built-in LED on `PC13` turns ON when set LOW |

!!! note "Power and voltage safety"
    All supported boards operate on **3.3 V** logic signals (bare ESP8266 `A0` pins accept `0–1.0 V`; NodeMCU and D1 Mini boards include an onboard divider for `0–3.3 V`). Connecting a **5 V** power supply directly to a board pin or driving a heavy motor without a relay or driver board can permanently damage the chip.

---

## Before You Begin

Make sure your computer meets these requirements:

- **Operating system:** Windows 10 or 11 (64-bit), macOS 12 or later, or Linux (Ubuntu 20.04+, Debian 11+, Fedora 38+).
- **Memory and storage:** At least 4 GB of RAM (8 GB recommended) and 2 GB of free disk space for the app and board tools.
- **USB data cable:** A USB-C or Micro-USB cable that carries **data**, not just charging power.

!!! warning "Charge-only cables will not detect your board"
    Many phone and battery-pack USB cables only contain power wires. If your board's power LED lights up when plugged in, yet **No Hardware** stays in the top bar, swap to a confirmed USB data cable.

---

## Step 1: Install Embedded Flow Studio

Download the latest installer package for your operating system from the **[Downloads Portal](../downloads.md)**:

=== "Windows"

    1. Double-click the `.msi` installer file.
    2. Read and accept the **Apache License 2.0** notice shown in the setup window.
    3. Follow the on-screen prompts to finish installation.
    4. Embedded Flow Studio copies `LICENSE`, `NOTICE`, and `THIRD_PARTY_NOTICES.md` directly into your installation folder for your records.

=== "Linux (Debian / Ubuntu)"

    1. Open a terminal in the folder containing the downloaded `.deb` package.
    2. Install the package with:
       ```bash
       sudo apt install ./Embedded-Flow-Studio-*.deb
       ```
    3. Legal notices and third-party license details are placed in `/usr/share/doc/embedded-studio/`.

=== "Linux (Fedora / RHEL)"

    1. Open a terminal in the folder containing the downloaded `.rpm` package.
    2. Install the package with:
       ```bash
       sudo dnf install ./Embedded-Flow-Studio-*.rpm
       ```
    3. Legal notices and third-party license details are placed in `/usr/share/doc/embedded-studio/`.

### Keeping Embedded Flow Studio Up to Date

Once installed, Embedded Flow Studio checks for new verified desktop releases automatically in the background without interrupting your work:

- **Top Toolbar Update Indicator:** Click the **Check for Updates** arrow icon (or the highlighted version pill when a newer release is ready) in the top-right toolbar to open the **Software Update** window.
- **Settings Panel:** Open **Settings → System & Logs → Software Updates** at any time to see your installed version and trigger a manual check.
- **Verified Installation:** Every update package is cryptographically verified before installation. Click **Download & Install** to monitor download progress, then click **Restart Now** to apply the update. On Linux workstations, your system may prompt for your administrator password to complete package installation.

---

## Step 2: Install the Board Compiler (`arduino-cli`)

Embedded Flow Studio uses a free helper program called `arduino-cli` behind the scenes to compile your visual flow into a ready-to-run board program and send it over USB. Install it once before your first upload.

=== "Windows (PowerShell)"

    ```powershell
    winget install Arduino.arduino-cli
    arduino-cli version
    ```

=== "macOS (Terminal)"

    ```bash
    brew install arduino-cli
    arduino-cli version
    ```

=== "Linux (Terminal)"

    ```bash
    curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | sh
    sudo mv bin/arduino-cli /usr/local/bin/
    arduino-cli version
    ```

Embedded Flow Studio checks your installed board cores in **System Diagnostics** and **automatically installs** missing `esp32:esp32` (for ESP32, ESP32-S3, ESP32-C3, and ESP32-C6) or `esp8266:esp8266` cores the first time you click **Flash**. To pre-install all supported board packages in advance, run these commands once in your terminal or PowerShell window:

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

!!! tip "Allow a few minutes for the initial download"
    Downloading all board packages takes around 1.8 GB of disk space and a few minutes depending on your internet connection. ESP32-C6 requires `esp32:esp32` **3.0.0 or newer**. You only need to run this setup once.

---

## Step 3: Set Up USB Port Access

Most boards connect either over **native USB** (ESP32-S3, ESP32-C3, ESP32-C6 — appearing as `/dev/ttyACM0` on Linux, `COMx` on Windows, or `/dev/cu.usbmodem*` on macOS) or via a small USB-to-serial chip (`/dev/ttyUSB0`, `COM3`, or `/dev/cu.usbserial...`).

=== "Windows"

    Native USB boards (**ESP32-S3, ESP32-C3, ESP32-C6**) work out of the box with Windows' built-in USB CDC driver. If a UART-bridge board does not appear under the hardware dropdown after plugging it in, install the driver matching the small chip near your board's USB connector:

    - **CP2102 / CP2104:** Silicon Labs Virtual COM Port (VCP) driver
    - **CH340 / CH341 / CH343:** WCH CH34x USB-to-Serial driver
    - **FT232R:** FTDI Virtual COM Port driver

=== "macOS"

    Modern macOS versions include drivers for most USB adapters out of the box. If a CH340 board does not appear, allow the driver under **System Settings → Privacy & Security** after installing it.

=== "Linux"

    Linux requires permission to talk to USB serial devices. Add your user account to the `dialout` group once, then sign out and sign back in:

    ```bash
    sudo usermod -aG dialout $USER
    ```

---

## Step 4: Launch and Verify Your First Flow

1. Open **Embedded Flow Studio**.
2. The workspace opens automatically with a ready-made starter example (**Emergency Stop / Limit Switch → Contact Debounce → Status LED / Relay + MQTT Alarm Publisher**).
3. Plug your board into a USB port and click the **Rescan USB Ports** circular arrow button in the top toolbar.
4. Click the **Hardware Device Diagnostics** icon next to the rescan button to confirm your board name, USB port path, and pin summary.

You are now ready to explore the workspace in [Chapter 2](02-workspace-tour.md) or jump straight into your first project in [Chapter 3](03-hands-on-examples.md).
