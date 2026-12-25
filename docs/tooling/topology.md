# Multi-Device Topology Studio (`.etopology`)

Enterprise systems consist of distributed microcontrollers collaborating across diverse communication links. The Multi-Device Topology Studio allows engineers to visualize and orchestrate complete distributed networks.

---

## Features & Workflow

1. Click **`Topology`** in the toolbar to enter the multi-MCU canvas.
2. Add device nodes (Gateway, Sensor Node, Actuator, Edge Controller) and assign their target hardware (`esp32`, `rp2040`, `stm32`).
3. Connect devices with communication links annotated by protocol:
   - **ESP-NOW**: 2.4 GHz peer mesh
   - **MQTT**: Shared broker topic bridge
   - **LoRa P2P**: Long-range Sub-1GHz RF telemetry
   - **Modbus TCP / RTU**: Industrial register polling
   - **UART**: Hardware serial link
4. Double-click any device node to open its embedded sub-flow directly on the main canvas.
5. Click **`Export Bundle`** to save an encrypted `.etopology` project archive containing the full multi-device system.
