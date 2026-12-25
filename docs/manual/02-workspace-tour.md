# Chapter 2: Tour of the Workspace

Embedded Flow Studio puts every tool in one clean window. You pick blocks from the left, connect and edit them on the center canvas, and watch live board output along the bottom.

![Embedded Flow Studio workspace in Light mode](images/workspace-light.png)

*The Embedded Flow Studio workspace in Daylight Light mode: top toolbar, block shelves on the left, canvas in the center, and resizable bottom panel.*

---

## Five Areas at a Glance

| Area | Where It Sits | What You Do Here |
|---|---|---|
| **Top Toolbar** | Across the top | Manage `.eflow` files, pick your USB board, run **Validate**, view **Code**, click **Flash**, open tools, and switch Light/Dark themes. |
| **Left Block Library** | Left side | Choose your **Target Silicon** board, search blocks, drag or click blocks onto the canvas, and view supported board features. |
| **Flow Canvas** | Center | Place blocks, adjust each block's settings right inside its card, connect wires, load **Presets**, and run **Simulate Flow**. |
| **Bottom Drawer** | Above the footer | Switch between **Dashboard**, **Serial Monitor**, **Pinout**, and **Live Logs**. Drag its top border up or down to resize. |
| **Status Bar** | Along the bottom | See USB port status, connection speed, check status (`Hardware Graph Verified`), and open or collapse bottom panels. |

!!! tip "Edit settings directly inside each block"
    There is no extra inspector sidebar to hunt through. Every pin dropdown, slider, and text box sits right inside the block card on the canvas.

---

## The Top Toolbar

The top toolbar is organized into three clear zones:

### Left Zone — Project Files & Version

- **App Title & Version Pill:** Shows `Embedded Flow Studio` and your installed version number.
- **File Menu:** Opens project and studio actions:
  - **New Flow** (`Ctrl+N` / `Command-N`): Clears the canvas to start fresh after confirming.
  - **Open Flow...** (`Ctrl+O` / `Command-O`): Opens a saved `.eflow` project file.
  - **Templates Library...**, **Version History...**, **Topology Studio...**, **Audit Trail Journal...**, **Lock / Unlock Flow...**: Shortcuts to studio tools.
  - **Save** (`Ctrl+S` / `Command-S`) and **Save As...** (`Ctrl+Shift+S` / `Shift-Command-S`): Saves your encrypted `.eflow` project file.
  - **Recent Flows:** Lists recently opened `.eflow` files for one-click reopening.
- **Active File Pill:** Displays the current project file name (or `Untitled Flow`) with a green lock icon showing project protection.

### Center Zone — Board Selection, Checks & Upload

- **Hardware Selector Pill:** Shows a status dot (green when connected, gray when unplugged), detected board and port dropdown, **Rescan USB Ports** (circular refresh icon), and **Hardware Device Diagnostics** (pulse icon).
- **Validate:** Checks all pins and connections against your board's hardware rules. Shows a red count badge if any errors need attention.
- **Code:** Opens the generated `C++` program viewer with a **Masking: ON** privacy switch and **Flash & Security Guide** tab.
- **Flash:** Compiles your flow and sends it to the connected board over USB. Shows upload progress as `Flashing N%`.

### Right Zone — Studio Tools, Theme & Preferences

From left to right: **Flow Templates**, **Version History**, **Multi-Device Topology**, **AI Hardware Advisor**, **Audit Trail**, **Flow Lock**, **Light / Dark Mode** toggle, and **Studio Settings** (gear icon).

---

## Left Block Library & Target Board

- **Target Silicon:** Picks which board family your flow is built for (`ESP32-WROOM-32`, `Raspberry Pi Pico (RP2040)`, or `STM32F401 (BlackPill)`).
- **Search nodes:** Filters the block list instantly as you type words like `mqtt`, `pwm`, or `json`.
- **Four Collapsible Block Shelves:** Click any category header to expand or collapse it:
  - **I/O Peripherals (10):** Inputs, outputs, screens, sensors, and serial links.
  - **Cloud & Networking (10):** Wi-Fi, MQTT, Bluetooth, radio links, web server, and wireless updates.
  - **Data & Logic (13):** Timers, math scaling, filters, thresholds, logic gates, and custom blocks.
  - **Power Management (1):** **Deep Sleep** battery-saving timer.
- **Adding Blocks:** Drag any block row from the shelf onto the exact spot you want on the canvas, or click a row to drop it near the center.
- **Hardware Capabilities:** At the bottom of the left panel, checkmarks show which features your chosen board supports.

---

## Flow Canvas & Starter Presets

![Embedded Flow Studio in Dark mode with the Starter Flow Presets menu open](images/workspace-dark.png)

*Precision Dark mode with the top-right **Presets** menu open, showing 6 ready-to-load flows.*

- **Top-Right Counter & Presets:** Displays `N nodes · M wires` (plus `Locked` when PIN lock is active). Click **Presets** to load any of 6 built-in starter circuits cleanly into the canvas.
- **Bottom-Left Canvas Controls:** Zoom in (`+`), zoom out (`-`), fit all blocks to the screen, or toggle interactive canvas locking.
- **Bottom-Right MiniMap:** Shows a bird's-eye overview of large flows. Drag inside the MiniMap to pan around quickly.
- **Bottom-Center Simulate Flow:** Starts on-screen simulation without needing a physical board attached.

---

## Signal Wire Color Guide

Each round port on the side of a block has a color showing what kind of signal flows through it. Match colors when drawing wires for clear, predictable behavior.

<svg viewBox="0 0 760 198" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Signal wire colors: Blue Digital, Amber Analog, Green String, Purple Trigger">
  <rect x="1" y="1" width="758" height="196" rx="14" fill="#F5F5F7" stroke="#E5E5EA" stroke-width="1.5"/>
  <rect x="20" y="18" width="350" height="74" rx="10" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.1"/>
  <circle cx="44" cy="42" r="8" fill="#0969DA"/>
  <path d="M56 42 L98 42" stroke="#0969DA" stroke-width="3" stroke-linecap="round"/>
  <text x="110" y="46" font-family="sans-serif" font-size="13.5" font-weight="700" fill="#1D1D1F">Blue — Digital (On / Off)</text>
  <text x="36" y="70" font-family="sans-serif" font-size="10.4" fill="#515154">Carries true/false or HIGH/LOW states (button, relay, alarm).</text>
  <rect x="390" y="18" width="350" height="74" rx="10" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.1"/>
  <circle cx="414" cy="42" r="8" fill="#D97706"/>
  <path d="M426 42 L468 42" stroke="#D97706" stroke-width="3" stroke-linecap="round"/>
  <text x="480" y="46" font-family="sans-serif" font-size="13.5" font-weight="700" fill="#1D1D1F">Amber — Analog / Numeric</text>
  <text x="406" y="70" font-family="sans-serif" font-size="10.4" fill="#515154">Carries decimal or whole numbers (voltage, temperature, speed).</text>
  <rect x="20" y="106" width="350" height="74" rx="10" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.1"/>
  <circle cx="44" cy="130" r="8" fill="#16A34A"/>
  <path d="M56 130 L98 130" stroke="#16A34A" stroke-width="3" stroke-linecap="round"/>
  <text x="110" y="134" font-family="sans-serif" font-size="13.5" font-weight="700" fill="#1D1D1F">Green — String / Payload</text>
  <text x="36" y="158" font-family="sans-serif" font-size="10.4" fill="#515154">Carries text or JSON messages (screen lines, MQTT, LoRa).</text>
  <rect x="390" y="106" width="350" height="74" rx="10" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.1"/>
  <circle cx="414" cy="130" r="8" fill="#7C3AED"/>
  <path d="M426 130 L468 130" stroke="#7C3AED" stroke-width="3" stroke-linecap="round"/>
  <text x="480" y="134" font-family="sans-serif" font-size="13.5" font-weight="700" fill="#1D1D1F">Purple — Trigger (Event Pulse)</text>
  <text x="406" y="158" font-family="sans-serif" font-size="10.4" fill="#515154">Carries a timing pulse telling a sensor or counter when to run.</text>
</svg>

!!! note "Mixing wire colors"
    If you wire a number (Amber) directly to an On/Off output (Blue), place a **Threshold** block in between to pick the exact number where the switch turns ON.

---

## Bottom Resizable Drawer & Status Bar

Drag the thin horizontal divider just above the bottom panel header to resize its height from `160px` to `520px`, or click any active tab in the bottom-right status bar to collapse the drawer and maximize canvas space.

- **Dashboard:** Auto-scaling live line chart for JSON numbers sent from your board over USB.
- **Serial Monitor:** Live text console for viewing board messages and sending commands.
- **Pinout:** Visual list of every pin on your chosen board, showing which pins are in use (`Allocated`), `Free`, boot-sensitive (`STRAPPING`), or `IN-ONLY`.
- **Live Logs:** Filterable event log of checks, builds, and uploads.
