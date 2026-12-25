# Changelog

All notable changes to **Embedded Flow Studio** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.9.0] - 2026-12-25

Initial open-source release of **Embedded Flow Studio** under the **Apache License, Version 2.0**.

### Added
- Licensed the entire repository under the **Apache License, Version 2.0** (`LICENSE`), with attribution and trademark notices in `NOTICE` and full dependency notices in `THIRD_PARTY_NOTICES.md`.
- Added open-source community health documents: `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `.github/ISSUE_TEMPLATE/`, and `.github/PULL_REQUEST_TEMPLATE.md`.
- Added GitHub Actions workflows (`.github/workflows/ci.yml`, `release.yml`, `docs.yml`, `fuzz.yml`) covering security scanning, SAST, dependency/license auditing, WebView/DAST checks, signed Linux (`.deb`/`.rpm`) and Windows (`.msi`) releases, GitHub Pages documentation, and parser fuzzing.
- Added pure-ASCII Apache 2.0 Windows installer license dialog (`src-tauri/installer/LICENSE.rtf`) and bundled `NOTICE` across desktop installers.
- Added `[licenses]` Apache-2.0 compatibility enforcement in `src-tauri/deny.toml`.
- Added flat GitHub Releases URL support (`--flat-ota-urls`) to `tools/ota_manifest.py` and `tools/generate_downloads_page.py`.

### Changed
- Configured over-the-air update endpoint to point to GitHub Releases (`https://github.com/hawfinchtechnologies/embedded-flow-studio/releases/latest/download/latest.json`).
- Provisioned a fresh Ed25519 Minisign signing keypair for public GitHub Releases over-the-air updates.
- Migrated documentation site metadata to GitHub Pages (`https://hawfinchtechnologies.github.io/embedded-flow-studio/`) and updated release notes and user manual PDF.
- Updated desktop security audit, CI policy, installer branding, downloads page, and pentest gate tests to validate Apache 2.0 licensing and GitHub Actions workflows.

### Includes All Capabilities Through v0.8.6
- 35 typed visual blocks (34 built-in + nested subflows) spanning Espressif (`esp32`, `esp32s3`, `esp32c3`, `esp32c6`, `esp8266`), RP2040, and STM32F401 targets.
- Real-time simulation, Serial Monitor, auto-scaling SVG Telemetry Dashboard, hardware-aware pinout validation, AES-256-GCM encrypted `.eflow` persistence, RBAC flow locking, HMAC-SHA256 tamper-evident audit logs, and headless CLI automation.
- ESP32-S3 USB CDC Wi-Fi IP logging and DTR/RTS handshake support, plus multi-input Modbus TCP holding register mapping.
