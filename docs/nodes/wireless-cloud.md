# Wireless Connectivity & Cloud Nodes

This section documents `wifi`, `mqtt_pub`, `mqtt_sub`, `mqtt_tls`, `ble_notify`, `esp_now`, `web_server`, and `ota_update`.

---

## 1. `wifi` — Station & AP Manager
- **Purpose:** Connects to Wi-Fi networks with automatic reconnect, or hosts an Access Point.
- **Handles:** Output: `connected` (`digital`), `ip` (`string`).
- **Parameters:**
  - `ssid` (string): Network name.
  - `password` (string): WPA2 passphrase.
  - `mode` (`"STA"` | `"AP"`, default `"STA"`): Station or Access Point.

---

## 2. `mqtt_pub` — Standard MQTT Publisher
- **Purpose:** Publishes telemetry payloads to an MQTT broker over TCP (port 1883 or 8883).
- **Handles:** Input: `payload` (`string` or `analog`).
- **Parameters:**
  - `broker` (string): Hostname or IP of broker (e.g. `broker.emqx.io`).
  - `port` (number, default 1883): Broker TCP port. Quick preset buttons for `1883 Plain` and `8883 Secure`.
  - `topic` (string): MQTT publish topic.
  - `qos` (0 | 1 | 2, default 0): Quality of Service.
  - `mqttUsername` (string, optional): Broker authentication username.
  - `mqttPassword` (string, optional): Broker authentication password/token (obfuscated in firmware).
  - `clientId` (string, optional): Custom MQTT Client ID (defaults to `ESP32-<hex>`).
  - `keepAlive` (number, default 60): MQTT keep-alive interval in seconds.
- **Multi-Input GPIO Status Payload:** Connecting a single digital input publishes `{"pin":4,"state":true,"value":1}`. Connecting two or more digital inputs (directly or through **Debounce** blocks) automatically combines all connected input states into one JSON snapshot message whenever any input initializes or changes: `{"inputs":[{"pin":4,"label":"Door 1","state":true,"value":1},{"pin":5,"label":"Door 2","state":false,"value":0}]}`.
- **Visual Status Pill:** Displays reactive connection state (`Anonymous` or `Authenticated`).
- **Security:** In obfuscated build mode, network credentials are XOR-masked (`0x5A`) in firmware binary.

---

## 3. `mqtt_sub` — Standard MQTT Subscriber
- **Purpose:** Subscribes to command and control topics on an MQTT broker and routes received payloads or trigger pulses to any downstream node (`json_extract`, `math_map`, `threshold`, `custom_code`, `pwm_out`, `gpio_out`, `oled_display`, `ble_notify`, `signal_filter`, `rate_limiter`, `latch`, `counter`, `string_format`, `uart_node`, `lora_p2p`, `spi_device`, `web_server`, `mqtt_pub`, `mqtt_tls`, `interval_timer`, `modbus_rtu`, `modbus_tcp`, `adc_in`, `rtos_task`, `deep_sleep`, `esp_now`, `ota_update`).
- **Handles:** Output: `payload` (`string`, received message text), `trigger` (`trigger`, boolean pulse emitted on every matching message).
- **Parameters:**
  - `broker` (string): Hostname or IP of broker.
  - `port` (number, default 1883): Quick preset buttons for `1883 Plain` and `8883 Secure`.
  - `topic` (string): MQTT subscription topic pattern.
  - `qos` (0 | 1 | 2, default 0): Quality of Service level.
  - `mqttUsername` (string, optional): Broker authentication username.
  - `mqttPassword` (string, optional): Broker authentication password/token.
  - `clientId` (string, optional): Custom MQTT Client ID.
  - `keepAlive` (number, default 60): MQTT keep-alive interval in seconds.
- **Multi-Output Fan-Out:** Connect a single **MQTT Subscriber** directly to one or multiple **Digital Output** blocks (as well as **PWM** or **JSON Extract** blocks) to switch multiple relays or indicators together from a single incoming command (`1`, `true`, `on`, `high`, or a positive number for `HIGH`; `0`, `false`, `off`, or `low` for `LOW`).
- **Visual Status Pill:** Displays reactive connection state (`Anonymous` or `Authenticated`).

---

## 4. `mqtt_tls` — Enterprise Mutual-TLS MQTT
- **Purpose:** Secure publish/subscribe communication with enterprise IoT brokers (AWS IoT Core, Azure IoT Hub, HiveMQ Cloud) with XOR credential masking in obfuscated builds, persistent broker hostname storage, and safe PEM literal handling.
- **Handles:** Input: `payload` (`string`, publishes immediately unless `trigger` is wired, in which case it caches the latest payload), `trigger` (`trigger`, publishes cached payload or `{"trigger":true}`). Output: `received` (`string`, subscribes on connect and dispatches incoming broker messages downstream).
- **Parameters:**
  - `broker` (string), `tlsPort` / `port` (number, default 8883). Quick preset buttons for `8883 TLS` and `8884 TLS`.
  - `topic` (string): MQTT publish/subscribe topic.
  - `qos` (0 | 1 | 2, default 0): Quality of Service (subscriptions clamp to broker/client limit `min(1, qos)`).
  - `caCert` (string): Root CA X.509 PEM certificate.
  - `clientCert` (string, optional): Client device X.509 certificate for mutual mTLS.
  - `clientKey` (string, optional): Client private key (stored encrypted in `.eflow`).
  - `mqttUsername` (string, optional): Enterprise broker authentication username / token.
  - `mqttPassword` (string, optional): Enterprise broker password / token.
  - `clientId` (string, optional): Custom MQTT Client ID (defaults to `ESP32-TLS-<hex>`).
  - `keepAlive` (number, default 60): MQTT keep-alive interval in seconds.
- **Multi-Input GPIO Status Payload:** When two or more digital inputs (direct or debounced) connect to the payload input, all connected input states are bundled into a single `{"inputs":[...]}` JSON snapshot (published immediately on change, or cached until the next trigger pulse when the `trigger` input is wired).
- **Visual Status Pill:** Displays reactive connection state (`TLS Encrypted` or `TLS · Auth`).

---

## 5. `ble_notify` — Bluetooth Low Energy GATT Server
- **Purpose:** Exposes sensor metrics and writable control characteristics to mobile apps without Wi-Fi, using a spinlock-protected RX mailbox and configurable notification rate throttling.
- **Handles:** Input: `notify` (`string` or `analog`, streamed to connected GATT clients). Output: `write` (`string`, dispatches client GATT characteristic writes downstream).
- **Parameters:**
  - `deviceName` (string, default `"ESP32-Flow-BLE"`): Bluetooth advertisement name.
  - `serviceUuid` (UUID string): Primary GATT service identifier.
  - `charUuid` (UUID string): Read/Write/Notify characteristic identifier.
  - `notifyOnChange` (boolean, default true): Suppress duplicate consecutive payloads.
  - `notifyIntervalMs` (number, minimum 10, default 1000): Minimum interval in milliseconds between GATT notifications.

---

## 6. `esp_now` — Ultra-Fast 2.4 GHz Peer-to-Peer
- **Purpose:** Low-latency (< 5ms) peer-to-peer messaging between ESP32 devices without an AP, using a thread-safe fixed-size RX mailbox and ESP32 Arduino Core 2.x / 3.x / IDF 5.5+ compatible callbacks.
- **Handles:** Input: `payload` (`string` or `analog`, transmits up to 250 bytes unless role is `"receiver"`). Output: `received` (`string`, dispatches received payloads downstream, filtered by `peerMac` when unicast).
- **Parameters:**
  - `espNowRole` (`"sender"` | `"receiver"` | `"both"`, default `"both"`): Transceiver direction.
  - `peerMac` (MAC address, default `"FF:FF:FF:FF:FF:FF"` for broadcast): Target peer MAC address (broadcast or unicast).
  - `channel` (number, 1 to 13, default 1): 2.4 GHz Wi-Fi channel (used directly when no `wifi` station node is present).

---

## 7. `web_server` — Embedded HTTP Web Server
- **Purpose:** Hosts an on-device HTML dashboard with escaped live telemetry, `/api/status` JSON metrics, and `/api/toggle` interactive command triggering (optional `?cmd=<value>` parameter or boolean state toggle).
- **Handles:** Input: `telemetry` (`string` or `analog`, updates latest telemetry displayed on `/` and `/api/status`). Output: `web_trigger` (`string`, fires downstream when `/api/toggle` or the dashboard Toggle / Trigger button is invoked).
- **Parameters:**
  - `webPort` (number, 1 to 65535, default 80): HTTP server listening port.
  - `webTitle` (string, default `"ESP32 Live Studio"`): Webpage header and document title (HTML-escaped).
  - `enableRestApi` (boolean, default true): Enables `/api/status` and `/api/toggle` JSON endpoints (`/api/toggle` is also active whenever `web_trigger` is wired).

---

## 8. `ota_update` — Over-The-Air Firmware Update Server
- **Purpose:** Allows flashing devices over Wi-Fi LAN (`arduino_ota`) or pulling firmware binaries over HTTP/HTTPS (`http_ota`) without physical USB access.
- **Handles:** Input: `trigger` (`trigger`, triggers an immediate HTTP OTA check or reports `arduino_ota` link status). Output: `status` (`string`, emits lifecycle status transitions such as `LISTENING`, `CHECKING`, `FLASHING`, `UP_TO_DATE`, `UPDATED`, `COMPLETE`, `NO_WIFI`, or `ERROR_<code>`).
- **Parameters:**
  - `otaMode` (`"arduino_ota"` | `"http_ota"`, default `"arduino_ota"`): Local LAN ArduinoOTA listener or HTTP/HTTPS binary polling (`HTTPUpdate`).
  - `otaPort` (number, 1024 to 65535, default 3232): ArduinoOTA listening TCP port.
  - `otaPassword` (string, default `"esp32-flow-admin"`): Authentication password for ArduinoOTA (XOR-obfuscated when silicon obfuscation is enabled).
  - `httpEndpoint` (string, default `"http://192.168.1.100:8080/firmware.bin"`): Firmware binary URL for `http_ota` mode (automatically selects `WiFiClientSecure` for `https://`).
