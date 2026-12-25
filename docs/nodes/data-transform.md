# Data Transformation & Formatting Nodes

This section documents `threshold`, `math_map`, `signal_filter`, `rate_limiter`, `string_format`, `json_extract`, and `custom_code`.

---

## 1. `threshold` — Value Comparator
- **Purpose:** Compares an analog value against a setpoint, emitting a Boolean digital signal.
- **Handles:** Input: `in` (`analog`). Output: `out` (`digital`).
- **Parameters:**
  - `threshold` (number, default 25.0): Numerical setpoint.
  - `operator` (`">"` | `">="` | `"<"` | `"<="` | `"=="` | `"!="`): Comparison rule.

---

## 2. `math_map` — Linear Scaler & Clamp
- **Purpose:** Linearly transforms input ranges (e.g. 0.0–3.3V into 0–100% tank level).
- **Handles:** Input: `in` (`analog`). Output: `out` (`analog`).
- **Parameters:**
  - `inMin`, `inMax` (numbers, default 0.0, 3.3): Source domain bounds.
  - `outMin`, `outMax` (numbers, default 0.0, 100.0): Target range bounds.
  - `clamp` (boolean, default true): Restricts output to `[outMin, outMax]`. Division-by-zero protected.

---

## 3. `signal_filter` — Noise Filter (EMA / SMA / Median)
- **Purpose:** Eliminates electrical noise and transient spikes from analog readings.
- **Handles:** Input: `in` (`analog`). Output: `out` (`analog`).
- **Parameters:**
  - `filterType` (`"EMA"` | `"SMA"` | `"MEDIAN"`): Filter algorithm.
  - `alpha` (number, default 0.3): Smoothing factor for Exponential Moving Average (0.01 to 1.0).
  - `windowSize` (number, default 8): Sample buffer depth for SMA/Median (2 to 64).

---

## 4. `rate_limiter` — Rate Throttler & Hysteresis
- **Purpose:** Prevents downstream flooding (e.g. MQTT spam) and eliminates relay chatter.
- **Handles:** Input: `in` (`analog`). Output: `out` (`analog`).
- **Parameters:**
  - `mode` (`"rate"` | `"hysteresis"`): Operating mode.
  - `minIntervalMs` (number, default 1000): Minimum time elapsed between emitted updates.
  - `upperThreshold`, `lowerThreshold` (numbers, default 25.0, 20.0): Deadband window for hysteresis.

---

## 5. `string_format` — Template String Formatter
- **Purpose:** Assembles structured strings and JSON payloads using template variables while retaining the latest value of every input slot across asynchronous updates.
- **Handles:** Input: `slot_0`, `slot_1`, `slot_2`, `slot_3` (`analog`). Output: `out` (`string`).
- **Parameters:**
  - `inputCount` (number, 1 to 4, default 2): Number of active numeric input slots.
  - `template` (string, default `{"sensor_val":{{slot_0}}}`): Format template (`{{slot_0}}`..`{{slot_3}}`; out-of-range slot tokens safely evaluate to `0.0`).
  - `precision` (number, 0 to 6, default 2): Floating-point decimal places.

---

## 6. `json_extract` — JSON Key Parser
- **Purpose:** Extracts numerical or string fields from incoming JSON payloads.
- **Handles:** Input: `json` (`string`). Output: `value` (`analog`), `text` (`string`).
- **Parameters:**
  - `jsonPath` (string, default `"temperature"`): Key identifier to extract.

---

## 7. `custom_code` — Sandboxed C++ Block
- **Purpose:** Executes custom C++ algorithms and specialized calculations.
- **Handles:** Input: `in1`, `in2` (`analog`). Output: `out` (`analog`).
- **Parameters:**
  - `code` (string): C++ expression (e.g. `return sqrt(in1 * in1 + in2 * in2);`).
- **Security Validation:** AST validation enforces balanced braces, prevents scope breakout, and forbids `#include`, `system()`, and `fork()`.
