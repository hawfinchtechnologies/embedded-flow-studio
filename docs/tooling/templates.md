# Shareable Flow Templates & Community Library

Embedded Flow Studio includes curated production templates and a credential sanitization engine.

---

## Curated Production Templates

1. **Smart Agricultural Irrigation System:** Soil moisture ADC, EMA filtering, relay valve, and MQTT publishing.
2. **Industrial Energy & Power Monitor:** Modbus RTU power meter, SSD1306 OLED, and TLS MQTT.
3. **Sub-1GHz Environmental Mesh Gateway:** LoRa P2P packet receiver and local HTTP dashboard.
4. **BLE Wearable Pulse & Health Tag:** I²C heart-rate sensor, rate limiter, and BLE GATT server.
5. **High-Frequency Vibration Alarm & Latch:** Piezoelectric ADC, SMA filter, hysteresis, and alarm latch.

---

## Credential Sanitization Engine

Click **`Share Current Flow (Sanitized)`** to export your flow without risking sensitive credentials. The sanitizer automatically strips:
- Wi-Fi SSIDs and WPA2 passphrases
- MQTT broker usernames, passwords, and tokens
- TLS private keys, client certificates, and CA bundles
- OTA firmware passwords and Web Server passwords
- Recursively sanitizes any nested subflow composite nodes
