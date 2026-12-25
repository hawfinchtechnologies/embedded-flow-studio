# Real-Time Canvas Simulation Mode

Simulation mode enables validating circuit logic, mathematical scaling, thresholding, and state transitions directly inside the desktop app before compiling or flashing to bare metal.

---

## Overview & Capabilities

```text
┌────────────────────────────────────────────────────────────────┐
│  ▶ Play   ⏸ Pause   ⏭ Step   Speed: [1x ▼]   Tick: 142 (7.1s) │
└────────────────────────────────────────────────────────────────┘
```

1. **Interactive Node Controls:**
   - Input nodes (`gpio_in`, `adc_in`) gain interactive controls directly on the canvas.
   - `gpio_in` displays an interactive toggle switch.
   - `adc_in` displays a continuous voltage slider (0.0V to 3.3V).
2. **Animated Glowing Wires:**
   - Active wire edges illuminate with an **emerald green glow (`#10B981`)** and animated flowing pulses.
3. **Live Value Badges:**
   - Hover over any wire to inspect the live floating value badge (e.g. `2.45V`, `true`, `"VAL: 24.5"`).
4. **Playback Controls:**
   - Play, Pause, Step-through, and Speed selectors (`0.5x`, `1x`, `2x`, `5x`).

---

## Behavioral Parity with C++ Firmware

The simulation engine evaluates each node using deterministic models that mirror the generated C++ mathematical operators and FreeRTOS state transitions, preserving behavioral parity with physical hardware:
- **EMA / SMA / Median Filters:** Accurate running averages.
- **SR Latches:** Set and reset priority rules.
- **Rate Limiters:** Enforces `minIntervalMs` rate throttling and deadband hysteresis.
- **Counters:** Increment, rollover, and reset rules.
