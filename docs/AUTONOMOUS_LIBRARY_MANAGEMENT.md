# Autonomous Embedded Library Management

This document defines how Embedded Flow Studio achieves **100% self-contained embedded compilation and library management**, eliminating the need for Arduino IDE, PlatformIO, or manual library installations.

---

## 1. Core Philosophy

**No User Friction**: When a user drags a node into the canvas (e.g., an MQTT Publisher, JSON Extractor, or WebServer), the studio platform must be fully responsible for resolving, downloading, and compiling the required embedded C++ libraries behind the scenes.

```text
[ Visual Flow Node: MQTT Subscriber / JSON Extractor ]
                 │
                 ▼
[ Code Generator: includes <PubSubClient.h>, <ArduinoJson.h> ]
                 │
                 ▼
[ Flasher Service: resolve_and_install_libraries() ]
                 │
  Does local toolchain have 'ArduinoJson'?
                 ├─► YES: Proceed to compilation
                 └─► NO:  arduino-cli lib install "ArduinoJson"
                 │
                 ▼
[ Xtensa GCC: Compiles firmware binary in isolated UUID directory ]
                 │
                 ▼
[ Bare-Metal Flashing over USB Serial (115200 baud) ]
```

---

## 2. Library Mapping Registry

The flasher service (`src-tauri/src/flasher/mod.rs`) maintains an automatic dependency registry mapping C++ header includes to official library names:

| C++ Header Include | Required Library Package | Target Block / Feature |
| :--- | :--- | :--- |
| `<PubSubClient.h>` | `PubSubClient` | MQTT Publisher & Subscriber |
| `<ArduinoJson.h>` | `ArduinoJson` | JSON Extractor & Telemetry Parsing |
| `<DHT.h>` | `DHT sensor library` | DHT11 / DHT22 Humidity & Temp |
| `<Adafruit_Sensor.h>`| `Adafruit Unified Sensor` | Base Sensor Abstraction |
| `<Adafruit_BME280.h>`| `Adafruit BME280 Library` | High-Precision Environmental Sensor |
| `<ModbusMaster.h>` | `ModbusMaster` | Industrial RS485 Modbus RTU |
| `<WiFi.h>` | *Built into ESP32 core* | Wi-Fi Station & Access Point |
| `<WebServer.h>` | *Built into ESP32 core* | Embedded On-Chip Web Server |
| `<ESPmDNS.h>` | *Built into ESP32 core* | Local mDNS Discovery (.local) |
| `<esp_now.h>` | *Built into ESP32 core* | ESP-NOW Sub-3ms P2P 2.4GHz RF |
| `<esp_sleep.h>` | *Built into ESP32 core* | Deep Sleep (~10µA) & Light Sleep |
| `<esp_timer.h>` | *Built into ESP-IDF core*| High-Precision Hardware Timers |

---

## 3. How New Blocks Are Added

When authoring a new visual flow node in `src/components/nodes/`:
1. Define the React Flow component and UI controls with typed sockets (`TypedHandle`).
2. In `src/services/codegen/`, emit the appropriate C++ `#include <Header.h>` and setup logic.
3. In `src-tauri/src/flasher/mod.rs`, ensure external libraries are registered in `resolve_and_install_libraries()`.
4. When the user clicks **"Flash Hardware"**, the desktop core automatically queries the local environment, installs any missing library in the background, and burns the code to bare-metal silicon.
