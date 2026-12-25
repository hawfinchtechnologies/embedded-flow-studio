# Power Management & System Diagnostics Nodes

This section documents `deep_sleep` and `proc_stats`.

---

## 1. `deep_sleep` — Ultra-Low-Power Sleep Manager
- **Purpose:** Enters Deep Sleep (~10 µA, resets on wake) or Light Sleep (~1 mA, RAM retained) at the end of `loop()` after flushing Serial and active MQTT traffic. Supports both triggered sleep (via `trigger` input or `proc_stats` broadcast) and standalone periodic sleep.
- **Handles:** Input: `trigger` (`trigger`, requests sleep when truthy; if unwired without `proc_stats`, sleeps at the end of each loop iteration).
- **Parameters:**
  - `sleepMode` (`"deep"` | `"light"`, default `"deep"`): Deep Sleep (`esp_deep_sleep_start`) or Light Sleep (`esp_light_sleep_start`).
  - `sleepSeconds` (number, default 60): RTC timer wakeup duration in seconds (minimum 1).
  - `wakePin` (number, optional): External RTC GPIO (`ext0`) wakeup pin.
  - `wakeLevel` (`"LOW"` | `"HIGH"`, default `"LOW"`): Logic level that wakes the MCU when `wakePin` is configured.

---

## 2. `proc_stats` — System Health Monitor
- **Purpose:** Periodically measures internal device health metrics and emits a JSON telemetry payload containing the chip model and each enabled metric. Supports multiple independent `proc_stats` nodes and routes `stats` to any connected sink (`mqtt_pub`, `mqtt_tls`, `oled_display`, `ble_notify`, `web_server`, `esp_now`, `uart_node`, `lora_p2p`, `spi_device`, `json_extract`, etc.), falling back to unwired `mqtt_pub` when `stats` has no outgoing connections.
- **Handles:** Output: `stats` (`string`, JSON telemetry payload).
- **Parameters:**
  - `intervalMs` (number, minimum 200, default 2000): Sampling and broadcast cadence in milliseconds.
  - `includeTemp` (boolean, default true): Include internal silicon temperature (`temp_c`).
  - `includeHeap` (boolean, default true): Include free heap memory in bytes (`free_heap`).
  - `includeUptime` (boolean, default true): Include CPU frequency (`cpu_mhz`) and uptime in seconds (`uptime_s`).
