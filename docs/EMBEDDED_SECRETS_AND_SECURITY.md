# Security & Flash Protection Architecture

Embedded Flow Studio applies defense-in-depth protections across both the compiled microcontroller firmware binary and the workstation environment.

---

## 1. Threat Model

In conventional embedded firmware, network credentials and broker endpoints are often compiled as plaintext string literals (`"SuperSecretPassword123"`). An attacker with binary or physical flash access can extract those credentials by:

1. **Static String Inspection:** Scanning `.bin` or `.elf` firmware images for printable ASCII sequences.
2. **Serial Flash Readback:** Reading external SPI flash over USB/UART debug headers.
3. **Bus Probing:** Capturing unencrypted flash fetches with a logic analyzer or oscilloscope.

---

## 2. Defense-in-Depth Security Model

```text
+-------------------------------------------------------------------------------+
| Tier 4: Secure Boot V2 (RSA-3072 / ECDSA Signature Verification)              |
+-------------------------------------------------------------------------------+
| Tier 3: Hardware Flash Encryption (AES-XTS-256 eFuse Silicon MMU)             |
+-------------------------------------------------------------------------------+
| Tier 2: Encrypted NVS Partition (Runtime Non-Volatile Decoupling)             |
+-------------------------------------------------------------------------------+
| Tier 1: Compile-Time Credential Masking (Enabled by Default in Studio)        |
+-------------------------------------------------------------------------------+
```

---

## 3. Compile-Time Credential Masking

When **Masking** is enabled (default), Embedded Flow Studio encodes sensitive credentials (Wi-Fi passphrases, MQTT broker hosts, topics, usernames, passwords, and OTA passwords) into masked byte arrays rather than plaintext ASCII literals:

```cpp
static const uint8_t MASK_KEY = 0x5A;
static const uint8_t OBF_WIFI_SSID[]   = { 0x1C, 0x3B, 0x39, /* ... */ };
static const uint8_t OBF_WIFI_PASS[]   = { 0x09, 0x23, 0x3E, /* ... */ };
static const uint8_t OBF_MQTT_BROKER[] = { 0x38, 0x28, 0x35, /* ... */ };

String deobfuscateSecret(const uint8_t* enc, size_t len, uint8_t key) {
  String out;
  out.reserve(len);
  for (size_t i = 0; i < len; ++i) {
    out += (char)(enc[i] ^ key);
  }
  return out;
}
```

### Security Properties

- **No Plaintext ASCII in Firmware Images:** Inspecting compiled binaries with `strings` reveals no cleartext passwords or endpoints.
- **Transient Volatile Decoding:** Credentials are reconstructed strictly in internal SRAM when initializing network connections and never written back to flash.
- **Code Inspection Toggle:** Engineers can switch between masked production output and readable source via the **Masking** toggle in the **Code** viewer.

---

## 4. C++ Literal Sanitization

Every user-supplied string field emitted into generated firmware—including MQTT topics, HTTP page titles, SD card paths, task names, and custom delimiters—is escaped automatically (`\"`, `\\`, `\n`, `\r`, and control codes) and clamped to strict buffer bounds so malformed text cannot break out of C++ literals or overflow stack buffers.

---

## 5. Host Workstation Protections

1. **Strict Content Security Policy (CSP):** Restricts the application view from loading unauthorized remote scripts or executing untrusted markup.
2. **Project Path Validation:** Rejects relative path traversal sequences (`..`) and restricts project file operations to valid `.eflow` locations.
3. **Isolated Build Workspaces:** Compiles firmware in per-session temporary directories that are automatically removed after compilation finishes or fails.
