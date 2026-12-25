# Chapter 4: Testing Before You Plug In

Always check your project on screen before sending it to physical hardware. Embedded Flow Studio gives you two tools—**Validate** and **Simulate Flow**—that find wiring mistakes and pin conflicts before you ever plug in a USB cable.

---

## Step 1: Check Hardware Rules with Validate

Click **Validate** in the top toolbar at any time. Embedded Flow Studio automatically checks your entire canvas against your selected board's physical limits.

### What Validate Checks

| Check | What It Catches | Example |
|---|---|---|
| **Duplicate Pin Conflicts** | Two blocks trying to use the same physical pin at the same time. | Wiring both a **Digital Output** and a **PWM Actuator** to `GPIO18`. |
| **Input-Only Pins** | Assigning an output block to a pin that can only read signals. | Setting **Digital Output** to `GPIO34` on an ESP32. |
| **Wi-Fi & Analog Sharing** | Using `ADC2` analog pins at the same time as a **Wi-Fi Station** block on ESP32. | Reading `GPIO4` (`ADC2`) while Wi-Fi is active; move to `GPIO34` (`ADC1`). |
| **Boot-Strapping Warnings** | Using pins that affect how an ESP32 starts up when powered on. | Wiring heavy loads to `GPIO12` (which selects flash memory voltage on boot). |
| **Port & Range Limits** | Invalid baud rates, I²C addresses, Modbus IDs, or unconnected blocks. | Setting a Modbus Slave ID outside `1–247`. |

### Reading Warnings vs. Errors

- **Green check (`Hardware Graph Verified`):** All pins and settings pass safely. You can click **Flash**.
- **Yellow banner (`Note:` on a block or warning count in footer):** Something works, but deserves care (such as using a boot-strapping pin). You can still upload after checking your wiring.
- **Red border (`Error:` on a block and red badge on Validate):** Unsafe or impossible hardware configuration. **Flash** stays disabled until you fix every red error.

---

## Step 2: Watch Signals Move with Simulate Flow

Click **Simulate Flow** at the bottom center of the canvas to test your logic step by step—even when no hardware board is connected.

![Embedded Flow Studio running live on-screen simulation](images/simulation-light.png)

*Active simulation in Light mode: live values (`true`) travel along glowing green wires while the bottom simulation bar tracks ticks and speed.*

### What Happens During Simulation

When **Simulate Flow** is active:

- **Input signals run automatically:** **Digital Input** sends `true`, **Interval Timer** pulses at your chosen interval, and **Analog Input** sweeps smoothly between `0.45 V` and `2.85 V` so you can watch filters, scalers, and thresholds respond across ticks.
- **Active wires glow green:** Any wire carrying an active signal turns emerald green, animates forward, and shows its current value directly on the wire (for example `true` or `2.14`).
- **Logic blocks compute live:** **Debounce Filter**, **Signal Filter**, **Threshold**, **Math Scaler**, **Rate Limiter**, **Logic Gate**, **SR Latch**, **Pulse Counter**, and **String Format** calculate real outputs every tick.

### Simulation Bar Controls

| Control | Label / Icon | What It Does |
|---|---|---|
| **Live Indicator** | `SIMULATING` (green dot) | Shows that the simulator is actively stepping your flow. |
| **Pause / Resume** | Pause / Play icon | Freezes the simulation on the current tick or resumes automatic steps. |
| **Step 1 Tick** | Skip-forward icon | Advances the flow by exactly one tick—ideal for inspecting counters and latches. |
| **Reset** | Circular arrow icon | Clears counters, latches, and tick count back to `0` and restarts cleanly. |
| **Playback Speed** | `0.5x` · `1x` · `2x` · `5x` | Slows down fast timers (`0.5x`) or speeds up slow timers (`5x`). |
| **Tick Counter** | `Tick #N` | Displays how many simulation cycles have run since starting. |
| **Exit Simulation** | `X` button | Stops the simulator and returns the canvas to normal editing. |

!!! tip "Use Step 1 Tick to check Threshold and Latch blocks"
    Click **Pause**, then tap **Step 1 tick** repeatedly while watching the wire numbers. You can verify the exact moment a voltage crosses your **Threshold** setpoint or triggers an **SR Latch**.
