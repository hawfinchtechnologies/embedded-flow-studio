# Embedded Flow Studio

<div class="efs-hero" markdown>
<p class="efs-hero-eyebrow">Visual Firmware Engineering Studio</p>
<h1>Design, simulate, and deploy microcontroller firmware.</h1>
<p class="efs-hero-lead">Build deterministic embedded logic for <strong>ESP32</strong>, <strong>ESP32-S3</strong>, <strong>ESP32-C3</strong>, <strong>ESP32-C6</strong>, <strong>ESP8266</strong>, <strong>RP2040</strong>, and <strong>STM32</strong> devices using typed visual blocks—verified on screen before a single byte reaches flash memory.</p>
<div class="efs-hero-actions" markdown>
[Download](downloads.md){ .md-button .md-button--primary }
[Getting Started](GETTING_STARTED.md){ .md-button }
[User Manual (PDF)](assets/Embedded-Flow-Studio-User-Manual.pdf){ .md-button }
</div>
</div>

---

<svg viewBox="0 0 760 148" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Three-step workflow: Design, Simulate, Deploy">
  <rect x="1" y="1" width="758" height="146" rx="14" fill="#F5F5F7" stroke="#E5E5EA" stroke-width="1.5"/>
  <rect x="24" y="22" width="204" height="104" rx="12" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.2"/>
  <circle cx="50" cy="48" r="13" fill="#0071E3"/>
  <text x="50" y="53" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">1</text>
  <text x="72" y="53" font-family="sans-serif" font-size="15" font-weight="700" fill="#1D1D1F">Design</text>
  <text x="38" y="80" font-family="sans-serif" font-size="11.5" fill="#515154">Connect typed blocks on the</text>
  <text x="38" y="98" font-family="sans-serif" font-size="11.5" fill="#515154">canvas and configure pins inline.</text>
  <text x="38" y="115" font-family="sans-serif" font-size="10.5" fill="#6E6E73">Digital · Analog · String · Trigger</text>
  <path d="M236 74 L268 74" stroke="#0071E3" stroke-width="2.5" stroke-linecap="round"/>
  <polygon points="268,68 278,74 268,80" fill="#0071E3"/>
  <rect x="282" y="22" width="204" height="104" rx="12" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.2"/>
  <circle cx="308" cy="48" r="13" fill="#16A34A"/>
  <text x="308" y="53" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">2</text>
  <text x="330" y="53" font-family="sans-serif" font-size="15" font-weight="700" fill="#1D1D1F">Simulate</text>
  <text x="296" y="80" font-family="sans-serif" font-size="11.5" fill="#515154">Validate hardware constraints and</text>
  <text x="296" y="98" font-family="sans-serif" font-size="11.5" fill="#515154">step through live signal flows.</text>
  <text x="296" y="115" font-family="sans-serif" font-size="10.5" fill="#6E6E73">Pin Safety · Zero-Hardware Test</text>
  <path d="M494 74 L526 74" stroke="#0071E3" stroke-width="2.5" stroke-linecap="round"/>
  <polygon points="526,68 536,74 526,80" fill="#0071E3"/>
  <rect x="540" y="22" width="196" height="104" rx="12" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.2"/>
  <circle cx="566" cy="48" r="13" fill="#7C3AED"/>
  <text x="566" y="53" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">3</text>
  <text x="588" y="53" font-family="sans-serif" font-size="15" font-weight="700" fill="#1D1D1F">Deploy</text>
  <text x="554" y="80" font-family="sans-serif" font-size="11.5" fill="#515154">Compile native C++ FreeRTOS code</text>
  <text x="554" y="98" font-family="sans-serif" font-size="11.5" fill="#515154">and inspect live board telemetry.</text>
  <text x="554" y="115" font-family="sans-serif" font-size="10.5" fill="#6E6E73">ESP32 · S3/C3/C6 · ESP8266 · RP2040 · STM32</text>
</svg>

---

## Explore Documentation

<div class="grid cards" markdown>

-   :material-download: **[Latest Release Downloads](downloads.md)**
    ---
    Installers for Windows (`.msi`) and Linux (`.deb`, `.rpm`) with SHA-256 verification manifests.

-   :material-rocket-launch: **[Getting Started Guide](GETTING_STARTED.md)**
    ---
    Install prerequisites, check toolchain health, build your first sensor-to-cloud flow, and flash hardware.

-   :material-book-open-page-variant: **[Comprehensive User Manual](USER_MANUAL.md)**
    ---
    Nine-chapter illustrated guide covering workspace layout, hands-on examples, board pinouts, and troubleshooting.

-   :material-chip: **[Block Library Reference](nodes/index.md)**
    ---
    Specifications, ports, parameters, and electrical limits for all built-in hardware, protocol, and logic blocks.

-   :material-play-circle-outline: **[Real-Time Simulation](tooling/simulation.md)**
    ---
    Test thresholds, filters, latches, and counters with interactive controls and live signal inspection.

-   :material-sitemap: **[Multi-Device Topology](tooling/topology.md)**
    ---
    Orchestrate distributed microcontroller systems across ESP-NOW, MQTT, LoRa P2P, Modbus, and UART links.

-   :material-history: **[Version History & Flow Diff](tooling/version-history.md)**
    ---
    Inspect visual graph changes across revisions and restore previous snapshots in one click.

-   :material-robot: **[AI Hardware Advisor](tooling/ai-advisor.md)**
    ---
    Verify strapping pins and ADC coexistence constraints or synthesize complete starter flows from plain text.

-   :material-shield-lock: **[Flow Locking & Signed Audit Trail](tooling/flow-locking.md)**
    ---
    Protect production wiring with PIN-locked parameter mode and [HMAC-SHA256 audit verification](tooling/audit-journal.md).

-   :material-console: **[Headless Studio CLI](tooling/headless-cli.md)**
    ---
    Automate flow validation, C++ export, hardware flashing, and audit checks inside headless build pipelines.

</div>

---

## Supported Platforms & Hardware

| Category | Supported Targets | Notes |
|---|---|---|
| **Desktop Operating Systems** | Windows 10 / 11 (64-bit), Ubuntu 20.04+ / Debian 11+ / Fedora 38+, macOS 12+ | Native installers bundle license notices and offline third-party compliance documentation |
| **Microcontroller Families** | ESP32, ESP32-S3, ESP32-C3, ESP32-C6 (`esp32:esp32`), ESP8266 (`esp8266:esp8266`), Raspberry Pi Pico (`rp2040`), STM32F401 BlackPill (`stm32`) | Compiles deterministic native C++ firmware with hardware-specific pin validation and bounded memory buffers |
| **Industrial & Wireless Buses** | Wi-Fi, MQTT, Mutual-TLS MQTT, BLE GATT, ESP-NOW, LoRa P2P, Modbus RTU/TCP, UART, I²C, SPI SD | Hardware conflict detection flags reserved flash and strapping pins prior to compilation |

---

## Built for Reliable Deployment

- **Silicon-Aware Validation:** Automatically checks internal SPI flash pins, Octal PSRAM/USB conflicts, input-only pin constraints, strapping levels, LEDC/UART limits, and ADC2 Wi-Fi coexistence before flashing.
- **Credential Protection:** Compiles Wi-Fi passphrases, MQTT credentials, and OTA secrets using transient in-memory decoding rather than plaintext flash literals.
- **Encrypted Project Storage:** Saves workflows in authenticated `.eflow` binary containers protected with AES-256-GCM encryption and machine-bound keys.
- **Tamper-Evident Auditability:** Signs flash, save, lock, and diagnostic actions with HMAC-SHA256 and supports one-click integrity verification.
