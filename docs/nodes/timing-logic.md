# Timing, Multitasking & Digital Logic Nodes

This section documents `interval_timer`, `rtos_task`, `logic_gate`, `latch`, and `counter`.

---

## 1. `interval_timer` — Periodic FreeRTOS Timer
- **Purpose:** Emits trigger pulses at precise time intervals using FreeRTOS software timers (`xTimerCreate` / `xTimerStart` / `xTimerStop`). Supports runtime start/stop via `enable` and re-arming in `oneShot` mode.
- **Handles:** Input: `enable` (`digital`, HIGH starts/re-arms timer, LOW stops timer). Output: `trigger` (`trigger`, timer fired pulse).
- **Parameters:**
  - `intervalMs` (number, default 1000): Pulse period in milliseconds (minimum 10ms).
  - `oneShot` (boolean, default false): Fires once then stops until re-enabled via `enable`.
  - `startOnBoot` (boolean, default true): Automatically runs on boot.

---

## 2. `rtos_task` — Multi-Core Task Pinning
- **Purpose:** Runs connected downstream circuits (`adc_in`, `i2c_sensor`, `modbus_rtu`, `modbus_tcp`, `mqtt_tls`, `lora_p2p`, `spi_device`, `ota_update`, `deep_sleep`, `gpio_out`, or signal chains) inside a real FreeRTOS worker task pinned to CPU Core 0 or Core 1 via `xTaskCreatePinnedToCore`. Suppresses duplicate autonomous polling on sensors owned by the task.
- **Handles:** Input: `enable` (`digital`, gates task execution when wired; defaults to enabled when unwired). Output: `tick` (`trigger`, executes connected targets each task cycle).
- **Parameters:**
  - `coreId` (0 | 1, default 1): Target CPU core affinity (Core 0 Protocol / Core 1 App).
  - `taskName` (string, default `"WorkerTask"`, max 16 chars): FreeRTOS task identifier.
  - `stackSize` (number, default 4096): Task stack size in bytes (2048 to 65536).
  - `priority` (number, default 1): FreeRTOS priority (1 to 24).
  - `taskDelayMs` (number, default 50): Loop yield delay (`vTaskDelay`) to prevent IDLE task starvation.

---

## 3. `logic_gate` — Boolean Combiner Gate
- **Purpose:** Combines 2 to 4 digital inputs using standard Boolean logic.
- **Handles:** Input: `in_0`, `in_1`, `in_2`, `in_3` (`digital`). Output: `out` (`digital`).
- **Parameters:**
  - `gateType` (`"AND"` | `"OR"` | `"NAND"` | `"NOR"` | `"XOR"`): Boolean operator.
  - `inputCount` (number, default 2): Number of active inputs (2 to 4).

---

## 4. `latch` — Set-Reset (SR) Flip-Flop
- **Purpose:** Stateful latching for safety interlocks, alarms, and push-on/push-off behavior.
- **Handles:** Input: `set` (`trigger`), `reset` (`trigger`). Output: `out` (`digital`).
- **Parameters:**
  - `initialState` (boolean, default false): Power-on state.
  - `autoResetMs` (number, default 0): Monostable timer in ms (0 = disabled, latch holds indefinitely).
  - `invertOutput` (boolean, default false): Inverts the output logic state.

---

## 5. `counter` — Pulse / Event Counter
- **Purpose:** Counts trigger edges (flow meters, encoder pulses, button presses) with dedicated reset and overflow pulse routing.
- **Handles:** Input: `step` (`digital`, pulse increment), `reset` (`digital`, clears count to 0 and emits reset count). Output: `count` (`analog`, current integer), `overflow` (`trigger`, pulse emitted when `maxCount` is reached).
- **Parameters:**
  - `maxCount` (number, default 100): Rollover count threshold.
  - `stepValue` (number, default 1): Count increment step.
  - `resetOnOverflow` (boolean, default true): Wraps count back to 0 on reach; otherwise saturates at `maxCount`.
  - `outputOnEvery` (number, default 1): Emit `count` downstream every N pulses.
