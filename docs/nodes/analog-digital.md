# Analog & Digital I/O Nodes

This section documents the basic physical pin interface nodes: `gpio_in`, `gpio_out`, `adc_in`, and `pwm_out`.

---

## 1. `gpio_in` — Digital Input
- **Purpose:** Reads binary physical logic levels from a GPIO pin (pushbuttons, limit switches, PIR motion sensors).
- **Silicon Capabilities:** Requires `gpio` capability.
- **Handles:** 
  - Output: `state` (`digital`)
- **Parameters:**
  - `pin` (number, default 0): Physical GPIO index.
  - `pullMode` (`"PULLUP"` | `"PULLDOWN"` | `"FLOAT"`): Internal resistor configuration.
  - `debounceMs` (number, default 50): Software edge debounce window in milliseconds.
  - `invert` (boolean, default false): Invert logic (active LOW).
- **Constraints:** Cannot use input-only pins with pull-ups on ESP32 (GPIO 34–39).

---

## 2. `gpio_out` — Digital Output
- **Purpose:** Drives physical actuators, relays, LEDs, and logic signals HIGH or LOW.
- **Silicon Capabilities:** Requires `gpio` capability.
- **Handles:** 
  - Input: `state` (`digital`)
  - Output: `current` (`digital`)
- **Parameters:**
  - `pin` (number, default 2): Physical GPIO index.
  - `initialState` (boolean, default false): Power-on boot state.
  - `invert` (boolean, default false): Active-low relay mode.
- **Constraints:** Cannot use input-only pins (GPIO 34–39 on ESP32). Warns on strapping pins (GPIO 0, 2, 12, 15).

---

## 3. `adc_in` — Analog Voltage Input
- **Purpose:** Samples 12-bit analog voltages from sensors (potentiometers, soil moisture, light sensors).
- **Silicon Capabilities:** Requires `adc` capability.
- **Handles:**
  - Input: `trigger` (`trigger`, optional — samples on demand when wired; otherwise polls autonomously)
  - Output: `voltage` (`analog`, 0.0–Vref), `raw` (`analog`, 0–4095)
- **Parameters:**
  - `adcPin` (number, default 34): ADC channel pin.
  - `attenuation` (`"0db"` | `"2.5db"` | `"6db"` | `"11db"`): Full-scale input range (11dB = 0–3.3V).
  - `samplesAvg` (number, default 8): Multi-sample hardware noise filter.
  - `pollIntervalMs` (number, default 100): Polling period in milliseconds.
- **Constraints:** On ESP32, ADC2 channels conflict with active Wi-Fi. Restricted to GP26–GP28 on RP2040.

---

## 4. `pwm_out` — Pulse Width Modulation Output
- **Purpose:** Generates hardware PWM signals for LED dimming, motor speed control, and servos.
- **Silicon Capabilities:** Requires `pwm` capability.
- **Handles:** 
  - Input: `duty` (`analog`, 0.0–1.0), `freq` (`analog`, optional)
- **Parameters:**
  - `pin` (number, default 4): PWM output GPIO.
  - `frequency` (number, default 5000): Frequency in Hertz (1 Hz to 40 MHz).
  - `resolution` (number, default 8): Bit resolution (1 to 16 bits; 8-bit = 0–255).
- **Constraints:** ESP32 uses LEDC hardware timers; maximum 16 concurrent channels.
