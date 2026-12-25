# AI Hardware Advisor & Flow Synthesizer

The AI Advisor combines offline silicon rule knowledge with natural language prompt-to-flow synthesis.

---

## Capabilities

### 1. Hardware & Pin Advisor
Consult silicon pin constraints in plain English:
- **ESP32 GPIO 12 (MTDI):** Explains flash voltage latching risk (CRITICAL brownout hazard) and recommends safe alternate pins (GPIO 18, 19, 21).
- **ADC2 & Wi-Fi Coexistence:** Explains SAR ADC2 contention when the Wi-Fi radio is active, and guides users to ADC1 channels (GPIO 32–39).
- **Input-Only Pins:** Explains absence of output drivers on GPIO 34–39.
- **RP2040 Analog Channels:** Restricts ADC advice to dedicated channels GP26–GP28.

### 2. Prompt-to-Flow Synthesizer
Type an engineering prompt (e.g., *"Read soil moisture every 5 seconds and trigger a relay on GPIO 23 if below 30%"*) to generate an end-to-end, validated visual flow graph ready to append or replace onto the canvas.
