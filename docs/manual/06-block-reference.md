# Chapter 6: Complete Block Reference

Embedded Flow Studio includes **34 built-in blocks** organized into four collapsible shelves in the left panel, plus **Subflow** containers you create on the canvas.

---

## I/O Peripherals (10 Blocks)

Use these blocks to read physical switches, voltages, sensors, and meters, or to drive lights, relays, motors, and screens.

| Block | What It Does | Key Settings & Defaults | Example Use |
|---|---|---|---|
| **Digital Input** | Reads an ON (`HIGH`) or OFF (`LOW`) signal from a pin. | Pin (`GPIO4`), Internal Resistor (`UP`, `DOWN`, `NONE`) | Pushbutton, door contact, limit switch |
| **Digital Output** | Turns a pin ON or OFF to control a relay or LED. | Pin (`GPIO2`) | Warning light, water pump relay, buzzer |
| **Debounce Filter** | Ignores brief electrical chatter when a switch flips. | Filter Delay (`50 ms`, range `5–500 ms`) | Clean noisy emergency-stop button presses |
| **PWM Actuator** | Sends rapid pulses to dim lights or vary motor speed. | Pin (`GPIO18`), Frequency (`5000 Hz`), Resolution (`8-bit`), Channel (`0`) | Cooling fan speed, LED dimmer, servo |
| **Analog Input** | Measures a voltage (`0 V` to `3.3 V`) and outputs volts and raw counts. | Pin (`GPIO34`), Attenuation (`11 dB`), Samples (`8`), Poll (`500 ms`) | Soil moisture probe, dimmer dial, light sensor |
| **I²C Sensor Bus** | Reads popular two-wire environmental and motion sensors. | Model (`BMP280`/`SHT31`/etc.), SDA (`21`), SCL (`22`), Address (`0x76`), Poll (`1000 ms`) | Room temperature, humidity, barometric pressure |
| **OLED Display** | Draws up to two text lines and an optional progress bar on a `128×64` screen. | Title (`System Status`), Address (`0x3C`/`0x3D`), Lines (`2`), Flip 180°, Progress Bar | Local dashboard gauge without a computer |
| **UART Serial** | Sends and receives plain text lines with external serial modules. | Port (`Serial2`), Baud (`115200`), RX (`16`), TX (`17`), Delimiter (`\n`) | GPS receiver, barcode scanner, modem |
| **RS485 Modbus** | Reads or writes registers on industrial meters and controllers. | Slave ID (`1–247`), Function (`FC03` Read / `FC06` Write), Reg Addr, Baud (`9600`), DE Pin (`4`) | Factory energy meter, motor drive, PLC |
| **SPI SD Logger** | Writes text readings to rotating log files on a memory card. | CS Pin (`GPIO5`), File (`/datalog.txt`), Max Size (`512 KB`), Timestamp (`ON`) | Long-term offline sensor recording |

---

## Cloud & Networking (10 Blocks)

Use these blocks to connect your board to Wi-Fi, send or receive cloud messages, link boards wirelessly, or update firmware without a cable.

| Block | What It Does | Key Settings & Defaults | Example Use |
|---|---|---|---|
| **Wi-Fi Station** | Joins your local wireless network and reconnects automatically. | SSID Network Name, Wi-Fi Password | Required for MQTT, WebServer, OTA updates |
| **MQTT Publish** | Sends text or sensor numbers to a message topic. | Broker (`broker.emqx.io`), Port (`1883`), Topic (`esp32/stats`), QoS (`0`/`1`/`2`) | Report alarms or room readings to a server |
| **MQTT Subscribe** | Listens to a topic and triggers actions when a message arrives. | Broker (`broker.emqx.io`), Port (`1883`), Topic (`factory/fan/speed`), QoS (`0`) | Remote fan control or relay switching |
| **WebServer** | Hosts a small live status web page directly on the board. | HTTP Port (`80`), Page Title (`ESP32 Live Studio`), REST API (`ON`) | View sensor readings from any browser on LAN |
| **ESP-NOW Link** | Sends tiny wireless messages straight between two ESP32 boards without Wi-Fi. | Peer MAC (`FF:FF:FF:FF:FF:FF`), Role (`both`), Channel (`1`) | Fast low-latency button-to-relay remote |
| **BLE GATT** | Shares readings or receives commands with phones over Bluetooth Low Energy. | Device Name (`ESP32-Flow-BLE`), Service/Char UUID, On Change (`ON`), Rate (`1000 ms`) | Mobile health or climate monitor |
| **LoRa P2P** | Transmits small packets over long distances using sub-GHz radio. | Frequency (`915.0 MHz`), SF (`7`), Bandwidth (`125 kHz`), TX Power (`17 dBm`), CS/RST/IRQ pins | Farm or outdoor field sensor link |
| **OTA Update** | Lets your board accept wireless program updates over Wi-Fi. | Mode (`arduino_ota`), Port (`3232`), Password | Update mounted ceiling or outdoor devices |
| **TLS MQTT** | Sends encrypted MQTT messages using a security certificate. | Broker Host, TLS Port (`8883`), Topic, QoS (`1`), CA Certificate (PEM) | Encrypted factory or cloud telemetry |
| **Modbus TCP** | Talks Modbus over Wi-Fi to networked controllers or acts as a server, mapping multiple connected inputs to sequential holding registers. | Mode (`Client`/`Server`), Server IP (`192.168.1.100`), Port (`502`), Unit ID (`1`), Start Addr (`0`), Count (`2`, sequential inputs) | Networked factory dashboard & multi-sensor PLC register bridge |

---

## Data & Logic (13 Blocks)

Use these blocks to time actions, clean noisy readings, convert units, compare numbers, combine signals, or build JSON text.

| Block | What It Does | Key Settings & Defaults | Example Use |
|---|---|---|---|
| **JSON Extract** | Pulls one named value out of an incoming JSON message. | Key Name (`speed`) | Extract `speed` from `{"speed": 65}` |
| **Math Scaler** | Converts a number range into a new range cleanly. | In Min/Max (`0–100`), Out Min/Max (`0–255`), Clamp Output Bounds (`ON`) | Convert `0–65535` meter count to `0–480 V` |
| **Threshold** | Compares a number to a limit and outputs ON (`true`) or OFF (`false`). | Operator (`>`, `<`, `>=`, `<=`, `==`, `!=`), Threshold Value (`50`) | Turn on pump when soil drops below `1.8 V` |
| **Custom Logic** | Runs your own short `C++` snippet on incoming numbers or text. | Return Type (`float`), Code Snippet | Special formula not covered by standard blocks |
| **Proc Telemetry** | Reports the board's own temperature, free memory, and uptime. | Interval (`2000 ms`), Temp / Memory / Uptime toggles | Monitor board health remotely |
| **Interval Timer** | Fires a purple trigger pulse on a repeating schedule or once at startup. | Interval (`1000 ms`), One-Shot (`OFF`), Start on Boot (`ON`) | Poll sensors every `5` seconds |
| **Signal Filter** | Smooths jittery sensor numbers or removes sudden spikes. | Algorithm (`EMA`, `SMA`, `Median`), Alpha (`0.20`), Window (`5`) | Calm noisy analog moisture readings |
| **String Format** | Inserts `1` to `4` live numbers into a text or JSON message template. | Input Sockets (`1–4`), Template (`{"sensor_val":{{slot_0}}}`), Precision (`2`) | Build `{"voltage": 2.14}` for MQTT or OLED |
| **Rate Limiter** | Slows down rapid updates or prevents rapid on/off chatter near a limit. | Mode (`Rate Limiter` / `Hysteresis`), Min Interval (`500 ms`), Upper/Lower bounds | Stop a heater relay from clicking rapidly |
| **Logic Gate** | Combines multiple ON/OFF wires using standard logic rules. | Gate (`AND`, `OR`, `NAND`, `NOR`, `XOR`), Inputs (`2`) | Sound alarm only if door open **AND** armed |
| **SR Latch** | Remembers an ON alert state until a separate reset pulse clears it. | Initial State (`OFF`), Auto-Reset (`0 ms`), Invert Output | Keep fault alarm lit until operator resets |
| **Pulse Counter** | Counts incoming pulses and fires when reaching a target limit. | Max Count (`100`), Step (`1`), Reset on Overflow (`ON`), Output Every (`1`) | Count wheel rotations or flow meter ticks |
| **FreeRTOS Task** | Runs a branch of your project as a dedicated background task on dual-core boards. | Core (`Core 0` / `Core 1`), Name (`WorkerTask`), Memory (`4096 B`), Delay (`50 ms`) | Keep fast sensor loops separate from Wi-Fi |

---

## Power Management & Canvas Containers

| Block | Category | What It Does | Key Settings & Defaults |
|---|---|---|---|
| **Deep Sleep** | Power Management | Puts the board into ultra-low-power sleep between readings to extend battery life. | Mode (`Deep ~10µA` / `Light ~1mA`), Timer Wakeup (`60 s`), Optional External Pin Wakeup |
| **Subflow** | Canvas Grouping | Bundles 2 or more selected blocks into one tidy reusable block (`Shift + Drag` → **Group into Subflow**). | Name, automatic boundary ports, read-only Inspector, **Ungroup** |

---

## Built-In Presets & Templates

Use **Presets** (top-right canvas bar) for quick one-click circuit layouts, or **Flow Templates** (top toolbar) for full guided projects.

| Source | Name | Target | Summary |
|---|---|---|---|
| **Presets** | Industrial Gateway | ESP32 | RS485 Modbus → Formatter → LoRa P2P & OTA |
| **Presets** | Smart Sensor Hub | ESP32 | Timer → I²C Sensor → OLED Display & BLE GATT |
| **Presets** | Sensor Telemetry Pipeline | ESP32 | Timer → Analog In → Signal Filter → Rate Limiter → Formatter → MQTT |
| **Presets** | JSON Telemetry Pipeline | ESP32 | MQTT Subscribe → JSON Extract → Math Scaler & Threshold → PWM & LED |
| **Presets** | Ingress → PWM Pipeline | ESP32 | MQTT Subscribe → Custom Logic → PWM Actuator & LED |
| **Presets** | MQTT Telemetry Flow | ESP32 | Wi-Fi Station → Proc Telemetry → MQTT Publish |
| **Templates** | Smart Agricultural Irrigation System | ESP32 | Beginner soil moisture & relay controller with cloud sync |
| **Templates** | Industrial Energy & Power Monitor | ESP32 | Advanced RS485 meter → Math Scaler → OLED & MQTT |
| **Templates** | Sub-1GHz Environmental Mesh Gateway | ESP32 | Intermediate LoRa receiver → JSON Extract → WebServer |
| **Templates** | BLE Wearable Pulse & Health Tag | ESP32 | Intermediate 4 Hz I²C sensor → Hysteresis → BLE GATT |
| **Templates** | High-Frequency Vibration Alarm & Latch | RP2040 | Intermediate 20 Hz analog sensor → SMA Filter → Threshold → SR Latch |
