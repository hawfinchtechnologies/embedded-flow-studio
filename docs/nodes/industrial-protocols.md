# Industrial Protocols & Serial Bus Nodes

This section documents `uart_node`, `modbus_rtu`, `modbus_tcp`, and `lora_p2p`.

---

## 1. `uart_node` — Hardware UART Transceiver
- **Purpose:** Communicates with GPS modules, barcode readers, and RS-232 industrial instruments with configurable direction mode (`rx`, `tx`, `rxtx`) and custom message framing delimiter.
- **Handles:** Input: `tx` (`string`, transmits payload unless configured `rx`-only). Output: `rx` (`string`, emits NUL-terminated framed lines unless configured `tx`-only).
- **Parameters:**
  - `uartPort` (number, 1 or 2, default 2): Hardware UART instance.
  - `baudRate` (number, default 115200): Baud rate (1200 to 921600).
  - `rxPin`, `txPin` (numbers, default 16, 17): Serial GPIO pins.
  - `uartMode` (`"rx"` | `"tx"` | `"rxtx"`, default `"rxtx"`): Direction mode; `tx` skips RX polling, `rx` skips TX writes.
  - `delimiter` (string, default `"\n"`): Message framing delimiter (`\n`, `\r\n`, `\r`, `\t`, or custom character such as `;`, `,`, `|`).

---

## 2. `modbus_rtu` — RS-485 Modbus RTU Master
- **Purpose:** Communicates with PLCs, VFD motor controllers, power meters, and industrial sensors over RS-485 (DE/RE direction control). Supports autonomous polling, external triggers, single- or multi-input FC06 register writes, and downstream status/error reporting.
- **Handles:** Input: `trigger` (`trigger`, on-demand poll or write), `write_val` (`analog`, clamped `0..65535` register value for FC06). When multiple inputs are wired into `write_val` (or `registerCount > 1` in FC06 mode), each input is mapped to a sequential holding register starting at `registerAddr` (`registerAddr + 0`, `registerAddr + 1`, ...) with per-register change tracking so earlier inputs are never overwritten. Output: `value` (`analog`, register value on success), `status` (`string`, `"OK"`, `"WRITE_OK"`, or `"ERR_0xXX"` emitted on both success and failure).
- **Parameters:**
  - `slaveId` (number, default 1): Modbus slave address (1 to 247).
  - `registerAddr` (number, default 1): Starting holding/input register address (0 to 65535).
  - `registerCount` (number, default 1): Number of sequential registers to read or write (auto-expands if more write inputs are wired).
  - `functionCode` (`3` | `4` | `6`, default `3`): FC03 Read Holding Registers, FC04 Read Input Registers, FC06 Write Single Register (iterates over each dirty register address in multi-input mode).
  - `baudRate` (number, default 9600): RS-485 baud rate.
  - `dePin` (number, default 4): RS-485 Direction Enable (DE/RE) GPIO.
  - `pollIntervalMs` (number, minimum 50, default 1000): Query polling period when not driven by `trigger`.

---

## 3. `modbus_tcp` — Industrial Modbus TCP Client / Server
- **Purpose:** Communicates over Ethernet/Wi-Fi with SCADA systems and PLCs (Ignition, FactoryTalk) as either a Modbus TCP Client (Master) or Server (Slave) supporting FC03, FC06, and FC16 with proper MBAP framing and exception responses.
- **Handles:**
  - **Inputs:** `trigger` (`trigger`, on-demand poll/write or server refresh), plus dedicated holding-register write handles `writeVal` (Register 0, `startAddress`) and `writeVal_1`..`writeVal_N` (Registers `1..N`, `startAddress + N`, up to 8 visible sockets on the block). Connecting multiple wires directly to `writeVal` also works automatically: each wire is assigned the next unused sequential holding register without overwriting Register 0, and the block's **Register Map** footer displays the exact address assigned to every connected source.
  - **Outputs:** `reg0` (`analog`, holding register 0 value), `registersJson` (`string`, JSON array of all configured holding registers), `connected` (`digital`, TCP link state on connect/disconnect transitions).
- **Multi-Input Register Behavior:**
  - **Server (Slave) mode:** Each wired input updates its dedicated slot in the holding-register bank (`startAddress + index`) and refreshes `registersJson` without clobbering sibling registers.
  - **Client FC06 (Write Single Register):** Tracks per-register changes and transmits an individual FC06 write to each changed `startAddress + index` address (or refreshes all configured registers on the poll cadence).
  - **Client FC16 (Write Multiple Registers):** Populates each wired slot in the holding-register bank and writes the full `regCount` block in a single FC16 transaction.
- **Parameters:**
  - `modbusTcpMode` (`"client"` | `"server"`, default `"client"`): Network role — Client (Master) or Server (Slave).
  - `serverIp` (string, default `"192.168.1.100"`): Target PLC IP address for client mode.
  - `tcpPort` (number, 1 to 65535, default 502): Standard Modbus TCP port.
  - `unitId` (number, 1 to 247, default 1): Modbus slave unit identifier.
  - `modbusFunction` (`3` | `6` | `16`, default `3`): Client function code — FC03 (Read Holding Registers), FC06 (Write Single Register), or FC16 (Write Multiple Registers).
  - `startAddress` (number, 0 to 65535, default 0): Starting holding register address (`startAddress + regCount` must not exceed `65536`).
  - `regCount` (number, 1 to 125, default 2): Number of holding registers to read/write/serve (automatically expands in generated firmware if more write inputs are connected).
  - `pollIntervalMs` (number, minimum 100, default 1000): Autonomous client polling cadence when `trigger` is not wired.

---

## 4. `lora_p2p` — LoRa Sub-1GHz RF Transceiver
- **Purpose:** Long-range, low-power peer-to-peer telemetry over kilometers without Wi-Fi.
- **Hardware:** SX1276 / SX1278 transceiver over SPI.
- **Handles:** Input: `tx` (`string`, transmits immediately unless `trigger` is wired, in which case it caches the latest TX buffer), `trigger` (`trigger`, sends cached `tx` packet or `"PING"`). Output: `rx` (`string`, received packet payload), `rssi` (`analog`, packet RSSI in dBm), `snr` (`analog`, signal-to-noise ratio in dB).
- **Parameters:**
  - `frequencyMhz` (number, default `915.0`): RF carrier frequency in MHz (e.g. `433.0`, `868.0`, `915.0`).
  - `spreadingFactor` (number, 7 to 12, default 7): Chirp spreading factor.
  - `bandwidthKhz` (number, default `125.0`): Bandwidth in kHz.
  - `codingRate` (number, 5 to 8, default 5): Forward error correction coding rate denominator (4/5..4/8).
  - `txPowerDbm` (number, default 17): Transmit output power in dBm.
  - `spiCsPin`, `resetPin`, `irqPin` (numbers, default 5, 14, 2): SPI control lines.
