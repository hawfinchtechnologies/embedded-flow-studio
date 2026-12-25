# Chapter 3: Hands-On Examples

Follow these four complete projects from start to finish. Each example gives you exact block settings, a wiring diagram, an on-screen test, and hardware steps.

---

## Example 1: Flicker-Free Warning Light & Alert

**Level:** Beginner · **Time:** 5 minutes · **Board:** ESP32

### What You Will Build
Physical pushbuttons and limit switches chatter for a few milliseconds when pressed, which can send dozens of false alarms. This project smooths a switch input, lights the board's built-in LED, and sends one clean alert message.

<svg viewBox="0 0 760 120" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Example 1 flow diagram">
  <rect x="1" y="1" width="758" height="118" rx="12" fill="#F5F5F7" stroke="#E5E5EA"/>
  <rect x="20" y="18" width="150" height="40" rx="8" fill="#FFFFFF" stroke="#D2D2D7"/>
  <text x="95" y="42" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="600" fill="#1D1D1F">Wi-Fi Station</text>
  <rect x="20" y="68" width="150" height="40" rx="8" fill="#FFFFFF" stroke="#0969DA" stroke-width="1.5"/>
  <text x="95" y="92" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="600" fill="#1D1D1F">Digital Input (GPIO 4)</text>
  <path d="M170 88 L235 88" stroke="#0969DA" stroke-width="2.2"/>
  <rect x="235" y="68" width="170" height="40" rx="8" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.5"/>
  <text x="320" y="92" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="600" fill="#1D1D1F">Debounce Filter (50 ms)</text>
  <path d="M405 88 L475 40" stroke="#7C3AED" stroke-width="2.2"/>
  <path d="M405 88 L475 88" stroke="#7C3AED" stroke-width="2.2"/>
  <rect x="475" y="20" width="245" height="38" rx="8" fill="#FFFFFF" stroke="#0969DA" stroke-width="1.5"/>
  <text x="597" y="43" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="600" fill="#1D1D1F">Digital Output (LED / GPIO 2)</text>
  <rect x="475" y="68" width="245" height="38" rx="8" fill="#FFFFFF" stroke="#16A34A" stroke-width="1.5"/>
  <text x="597" y="91" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="600" fill="#1D1D1F">MQTT Publish (machine1/alarm)</text>
</svg>

### Step-by-Step Setup
1. Open Embedded Flow Studio. This starter flow is already on your canvas by default (or click **File → New Flow** and rebuild it from the left panel).
2. Click **Digital Input** (`Emergency Stop / Limit Switch`), choose `GPIO4` in **Target Pin**, and select **UP** under **Internal Resistor**.
3. On **Debounce Filter** (`Contact Debounce`), leave **Filter Delay** at `50 ms`.
4. On **Digital Output** (`Status LED / Relay`), confirm **Target Pin** is `GPIO2` (the onboard LED on most ESP32 boards).
5. On **Wi-Fi Station**, enter your **SSID Network Name** and **Wi-Fi Password**.
6. On **MQTT Publish**, keep **Broker Host** `broker.emqx.io`, **Port** `1883`, and set **MQTT Topic** to `factory/machine1/alarm`.
7. Click **Validate** in the top bar. You will see `Hardware Graph Verified` (with a yellow strapping advisory on `GPIO2`, which is safe for an indicator LED).

### Test on Screen & Upload
1. Click **Simulate Flow** at the bottom center of the canvas.
2. Notice all three wires glow green and display `true`, confirming signals pass cleanly through the debounce filter to both the LED and alert publisher.
3. Click **X** on the simulation bar to exit, select your USB board in the top bar, and click **Flash**.

---

## Example 2: Automatic Plant Watering Pump

**Level:** Beginner · **Time:** 10 minutes · **Board:** ESP32

### What You Will Build
Read a soil moisture sensor every 5 seconds, smooth out noisy readings, switch on a relay when the soil gets dry (`< 1.8 V`), and send an update over Wi-Fi.

<svg viewBox="0 0 760 112" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Example 2 plant watering flow diagram">
  <rect x="1" y="1" width="758" height="110" rx="12" fill="#F5F5F7" stroke="#E5E5EA"/>
  <rect x="16" y="36" width="112" height="40" rx="8" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.5"/>
  <text x="72" y="60" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="600" fill="#1D1D1F">Timer (5000 ms)</text>
  <path d="M128 56 L152 56" stroke="#7C3AED" stroke-width="2"/>
  <rect x="152" y="36" width="122" height="40" rx="8" fill="#FFFFFF" stroke="#D97706" stroke-width="1.5"/>
  <text x="213" y="60" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="600" fill="#1D1D1F">Analog In (GPIO34)</text>
  <path d="M274 56 L298 56" stroke="#D97706" stroke-width="2"/>
  <rect x="298" y="36" width="120" height="40" rx="8" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.5"/>
  <text x="358" y="60" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="600" fill="#1D1D1F">Signal Filter (EMA)</text>
  <path d="M418 56 L442 56" stroke="#D97706" stroke-width="2"/>
  <rect x="442" y="36" width="132" height="40" rx="8" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.5"/>
  <text x="508" y="60" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="600" fill="#1D1D1F">Threshold (&lt; 1.8 V)</text>
  <path d="M574 56 L598 34" stroke="#0969DA" stroke-width="2"/>
  <path d="M418 66 L598 82" stroke="#D97706" stroke-width="1.8" stroke-dasharray="4 2"/>
  <rect x="598" y="14" width="144" height="36" rx="8" fill="#FFFFFF" stroke="#0969DA" stroke-width="1.5"/>
  <text x="670" y="36" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="600" fill="#1D1D1F">Pump Relay (GPIO2)</text>
  <rect x="598" y="62" width="144" height="36" rx="8" fill="#FFFFFF" stroke="#16A34A" stroke-width="1.5"/>
  <text x="670" y="84" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="600" fill="#1D1D1F">MQTT Publish</text>
</svg>

!!! tip "Fast shortcut via Templates"
    Click **Flow Templates** in the top toolbar and load **Smart Agricultural Irrigation System** to place this flow on the canvas in one click, or build it below to practice wiring.

### Step-by-Step Setup
1. Click **File → New Flow** to start with a blank canvas.
2. From **Data & Logic**, drag **Interval Timer** onto the canvas and set **Interval (ms)** to `5000`.
3. From **I/O Peripherals**, drag **Analog Input**, set **Target ADC Pin** to `GPIO34` (safe to use alongside Wi-Fi), **Attenuation** to `11 dB (0 ~ 3.3V)`, and **Oversampling** to `8 samples`.
4. Wire **Interval Timer** (`trigger`) → **Analog Input** (`trigger`).
5. Drag **Signal Filter** (**Data & Logic**), pick **EMA**, and set **Smoothing Alpha (α)** to `0.25`. Wire **Analog Input** (`voltage`) → **Signal Filter** (`in`).
6. Drag **Threshold**, pick operator `<`, and set **Threshold Value** to `1.8`. Wire **Signal Filter** (`out`) → **Threshold** (`in`).
7. Drag **Digital Output** (`GPIO2`) and wire **Threshold** (`out`) → **Digital Output** (`in`).
8. Add **Wi-Fi Station** (enter your network) and **MQTT Publish** (set topic `farm/irrigation/valve`), then wire **Signal Filter** (`out`) → **MQTT Publish** (`payload`).

### Test on Screen & Upload
1. Click **Simulate Flow**. Notice **Analog Input** sweeps a smooth test wave between `0.45 V` and `2.85 V` automatically across ticks.
2. Watch the wire after **Threshold**: whenever the smoothed voltage drops below `1.8 V`, the output switches `true` and the wire glows green.
3. Click **Validate**, connect your ESP32 over USB, and click **Flash**.

---

## Example 3: Room Climate Monitor with Screen & Phone Broadcast

**Level:** Intermediate · **Time:** 12 minutes · **Board:** ESP32

### What You Will Build
Read temperature from a two-wire digital sensor, show the value and a progress bar on a small OLED screen, and broadcast readings over Bluetooth Low Energy (BLE) to a phone app.

### Step-by-Step Setup
1. Click **Presets** in the top-right corner of the canvas and choose **Smart Sensor Hub** (or drag the four blocks below onto a blank canvas).
2. On **Interval Timer** (`Sample Clock`), set **Interval (ms)** to `1000`.
3. On **I²C Sensor Bus**, select **BMP280 (Temp & Pressure)** (or **SHT31**), confirm **SDA Pin** = `21`, **SCL Pin** = `22`, **Address (Hex)** = `0x76` (or `0x44` for SHT31), and **Poll Rate (ms)** = `1000`.
4. On **OLED Display**, enter **Display Title** `Room Climate`, keep **I2C Address** `0x3C`, and check **Progress Bar**.
5. On **BLE GATT**, set **Advertised Name** to `Room-Climate` and keep **On Change Only** checked.
6. Confirm the 4 wires match:
   - `Sample Clock (trigger)` → `I²C Sensor Bus (trigger)`
   - `I²C Sensor Bus (value)` → `OLED Display (line_1)` and `OLED Display (progress)`
   - `I²C Sensor Bus (json)` → `BLE GATT (notify)`

### Read Live Charts in the Studio
1. Click **Validate**, plug in your ESP32, and click **Flash**.
2. Open the **Dashboard** tab in the bottom bar to plot any JSON numbers the board sends over USB (for example `{"temp": 24.5, "pressure": 1013}`).
3. Open any BLE scanner app on your phone and connect to **Room-Climate** to see live readings update wirelessly.

---

## Example 4: Factory Voltage Meter with Supervisor PIN Lock

**Level:** Advanced · **Time:** 15 minutes · **Board:** ESP32

### What You Will Build
Poll an industrial RS485 power meter, convert raw register counts (`0–65535`) into Volts (`0–480 V`), display line voltage on a panel screen, send readings securely over encrypted MQTT, and lock the wiring with a supervisor PIN so floor operators cannot break connections.

### Step-by-Step Setup
1. Start a blank flow and drag **Interval Timer** (`1000 ms`), **RS485 Modbus**, **Math Scaler**, **OLED Display**, **Wi-Fi Station**, and **TLS MQTT**.
2. On **RS485 Modbus**, set **Slave ID** `1`, **Function Code** `FC03: Read Holding`, **Register Addr** `1`, **Baud** `9600`, and **DE Pin** `GPIO4`.
3. On **Math Scaler**, set **In Min** `0`, **In Max** `65535`, **Out Min** `0`, **Out Max** `480`, and keep **Clamp Output Bounds** checked.
4. Wire **Interval Timer** (`trigger`) → **RS485 Modbus** (`trigger`), **RS485 Modbus** (`value`) → **Math Scaler** (`in`), **Math Scaler** (`out`) → **OLED Display** (`line_1`), and **Math Scaler** (`out`) → **TLS MQTT** (`payload`).
5. On **TLS MQTT**, enter your broker host (`Port 8883`), topic `factory/meter/voltage`, and paste your broker's PEM certificate.
6. Click **Validate** and **Simulate Flow** to verify scaled numbers move cleanly across ticks.

### Protect the Wiring with Flow Lock
1. Click **Flow Lock** (padlock icon in the top-right toolbar).
2. Enter a supervisor PIN (at least 4 characters) and confirm it.
3. Under **Editable Operational Fields**, check **Wi-Fi SSID**, **Wi-Fi Password**, **MQTT Broker Host**, and **MQTT Topics**, then click **Lock Flow**.
4. A yellow banner confirms **Flow Locked (Parameter Mode)**. Operators can update site Wi-Fi or broker details without moving or deleting any block or wire.
