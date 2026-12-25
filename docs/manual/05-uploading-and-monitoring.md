# Chapter 5: Uploading & Reading Live Data

Once your flow passes **Validate** and behaves cleanly in **Simulate Flow**, you are ready to inspect the generated program, upload it to your board, and monitor live hardware telemetry.

---

## Step 1: Connect and Inspect Your Board

1. Connect your microcontroller to your computer using a USB data cable.
2. In the center of the top toolbar, click the **Rescan USB Ports** icon (circular arrow) inside the hardware pill.
3. Choose your detected board and serial port from the dropdown (for example `ESP32 (COM3)` on Windows or `ESP32 (/dev/ttyUSB0)` on Linux).
4. Click the **Hardware Device Diagnostics** pulse icon beside the dropdown to check:
   - **OS Port Path** and **USB Hardware ID** (vendor and product ID)
   - **Chip Family & CPU** (for example `ESP32-WROOM-32`)
   - **Hardware Constraints Summary:** total pins, boot-strapping pin count, and input-only pin count.

---

## Step 2: Inspect Generated Code (Optional)

Click **Code** in the top toolbar to preview the complete `C++` program that Embedded Flow Studio builds from your visual blocks.

- **C++ Source tab:** Read the generated code or click **Copy Code** to copy it to your clipboard.
- **Credential Masking toggle (`Masking: ON` / `Plaintext Strings`):** By default, Wi-Fi passwords and network credentials are hidden inside masked byte arrays instead of readable text strings. Click the button if you need to inspect plaintext strings while testing.
- **Flash & Security Guide tab:** Shows manual compilation tips, an MQTT web testing link, and flash memory protection guidance.

---

## Step 3: Upload Firmware with Flash

1. Select your board profile from the **Target Silicon** dropdown in the left sidebar (for example **ESP32-WROOM-32**, **ESP32-S3-DevKitC-1**, **ESP32-C3**, **ESP32-C6**, or **ESP8266**). Target Silicon selection is mandatory before flashing; if no board profile is chosen, clicking **Flash** displays a clear board-selection notice and focuses the **Target Silicon** selector.
2. Confirm that the **Validate** button shows a green checkmark (`0` errors) and your board appears in the top hardware dropdown.
3. Click the blue **Flash** button in the center toolbar. If the connected USB hardware unambiguously identifies as a different microcontroller family than your selected Target Silicon, Embedded Flow Studio prompts you to confirm before continuing.
4. Embedded Flow Studio automatically:
   - Re-checks all hardware pin and board rules.
   - Generates the board program and installs standard block libraries if needed.
   - Compiles the program via `arduino-cli` and writes it to your board over USB.
5. Watch the progress percentage on the button (`Flashing N%`) and open **Live Logs** in the bottom bar to watch compiler and upload messages. Any flashing error or completion status is also displayed in an on-screen notification.

!!! warning "Do not unplug the USB cable while Flashing"
    Wait until **Flashing** completes and returns to **Flash** before unplugging or resetting your board. If an ESP32 sits waiting to connect, see the manual **BOOT** button tip in [Chapter 9](09-troubleshooting-and-glossary.md).

---

## Step 4: Monitor Live Data in the Bottom Drawer

Click any of the four tabs in the bottom-right status bar to open or collapse the bottom panel. Drag the top edge of the panel up or down to resize it (`160px` to `520px`).

### Serial Monitor

View raw text printed by your board over USB and send test commands back.

1. Confirm your board is selected in the top bar.
2. Pick the matching speed in the baud dropdown (`115200 baud` by default; range `9600` to `921600`).
3. Click **Connect**. The indicator dot turns green and blinks while open.
4. Use the toolbar buttons to toggle **Auto-scroll** (down arrow), **Copy** all text, or **Clear** (trash icon).
5. To send a command to your board, type into the bottom input box, select a line ending (`CRLF (\r\n)`, `LF (\n)`, `CR (\r)`, or `No Ending`), and click **Send** (or press `Enter`).
6. Click **Disconnect** before clicking **Flash** again, because a board cannot upload while the serial port is open.

!!! tip "ESP32-S3, ESP32-C3, and ESP32-C6 Native USB Serial Output"
    Native USB boards briefly wait (up to 3 seconds) at startup for USB readiness and automatically report their current Wi-Fi connection status and assigned IP address whenever you click **Connect** in **Serial Monitor**. On development boards with two USB-C ports labeled **USB** and **UART**, connect your cable to the native **USB** port to view Serial Monitor output.

### Dashboard (Live Telemetry Charts)

Plot real-time numbers sent by your board whenever it prints JSON lines over USB—such as:

```json
{"temp": 24.5, "pressure": 1013}
```

- **Time Windows:** Switch between `1m`, `5m`, and `30m` rolling views (stores up to `5,000` data points).
- **Channels Bar:** Click any colored channel pill above the chart to show or hide that measurement line.
- **Hover Crosshair:** Move your pointer across the chart to inspect exact timestamped readings for every visible channel.
- **Toolbar Actions:** Click **Pause / Resume** to freeze incoming samples, **Clear** to reset the chart, or **CSV** to download captured data as a spreadsheet file.

### Pinout Inspector

Check which physical pins your flow uses at a glance: **Allocated** (blue) names the assigned block, **Free** pins are open, **STRAP** (amber) marks boot-sensitive pins with safety notes, and **IN-ONLY** (red) marks pins that cannot drive outputs.

### Live Logs

Inspect background status events from validation, saving, diagnostics, and uploads: filter by keyword (**Search logs...**) or severity (**ALL**, **ERROR**, **WARN**, **INFO**, **DEBUG**), and toggle **Auto-scroll**, **Copy**, or **Clear**.
