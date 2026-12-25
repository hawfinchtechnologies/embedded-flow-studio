# Threat Model — Embedded Flow Studio

> **Product:** Embedded Flow Studio (Desktop Workbench & Headless CI/CD CLI)
> **Owner:** Platform Security
> **Version Baseline:** `v0.9.0`
> **Last Updated:** 2026-12-25

---

## 1. Scope & Security Objectives

Embedded Flow Studio is a local-first desktop workbench (React/TypeScript UI inside a Tauri 2 WebView backed by a Rust core) and headless CLI used to design, validate, simulate, encrypt, and flash microcontroller firmware (ESP32, ESP32-S3, ESP32-C3, ESP32-C6, ESP8266, RP2040, STM32).

Primary security objectives:
- **Confidentiality:** Protect flow projects (which may contain Wi-Fi SSIDs, MQTT/TLS credentials, and OTA passwords) using authenticated encryption at rest (`.eflow`, AES-256-GCM) and strict owner-only file permissions (`0600` on POSIX).
- **Integrity & Non-Repudiation:** Detect any modification or corruption of persisted flows, snapshots, and the HMAC-SHA256 signed audit journal (`audit_journal.jsonl`), and authenticate software updates with Minisign.
- **Least Privilege & Air-Gapped Execution:** Eliminate unnecessary Tauri plugins (`tauri-plugin-shell` removed), enforce strict CSP with zero external font/script loads, and confine filesystem/CLI paths strictly to validated destinations.
- **Availability & Parser Resilience:** Bound untrusted file allocations (`MAX_FLOW_FILE_BYTES = 16 MiB`) and continuously fuzz binary, JSON graph, audit, and CLI/path parsers.

---

## 2. Architecture & Data Flow Diagram

```mermaid
flowchart LR
    User["Operator / CI Pipeline"]
    subgraph TB1["TB-1: WebView Renderer (Untrusted DOM)"]
        UI["React Workbench (Strict CSP)"]
    end
    subgraph TB2["TB-2: Rust Core & Headless CLI"]
        IPC["Tauri IPC Commands (core/updater/process)"]
        VAL["GraphValidator & Path Guards"]
        CRYPT["FlowStorage (AES-256-GCM, 16 MiB Cap)"]
        AUD["AuditLogger (HMAC-SHA256 JSONL)"]
        CLI["Headless CLI Runner"]
    end
    subgraph TB3["TB-3: Local OS & Hardware"]
        FS["Config Dir (.platform_key, workspace.eflow, audit_journal.jsonl, history/)"]
        ACLI["arduino-cli Subprocess & Temp Sketch Dir"]
        USB["USB Serial Port (ESP32 Family / ESP8266 / RP2040 / STM32)"]
    end
    subgraph TB4["TB-4: Packaging, Signing & OTA Updates"]
        UPD["GitHub Releases OTA Manifest & Signed Bundles (HTTPS + Minisign Ed25519)"]
    end

    User --> UI
    User --> CLI
    UI -- "Typed IPC" --> IPC
    IPC --> VAL
    CLI --> VAL
    VAL --> CRYPT
    VAL --> AUD
    CRYPT -- "0600 R/W" --> FS
    AUD -- "0600 Append" --> FS
    IPC --> ACLI
    CLI --> ACLI
    ACLI --> USB
    UPD -. "Verified Binary" .-> User
```

### Trust Boundaries
- **TB-1 (WebView <-> Rust IPC):** Renderer DOM is treated as untrusted; all paths, IDs, and graph structures are validated in Rust before touching disk or hardware.
- **TB-2 (Application <-> Local Filesystem):** `.eflow` files imported from external engineers or CI runners, snapshot IDs, and audit export paths cross into local user storage.
- **TB-3 (Application <-> External Toolchain & Serial Devices):** Firmware compilation invokes `arduino-cli` with explicit argument arrays (never a shell) and interacts with physical serial nodes.
- **TB-4 (Distribution <-> End-User Workstation):** Windows NSIS/WiX and Linux DEB/RPM installers, Authenticode timestamps, and Minisign-verified updater manifests.
- **TB-5 (CI/CD Supply Chain):** Pinned container images, locked Rust/npm dependency graphs, static/dynamic pentest gates, and compiled binary hardening.

---

## 3. STRIDE Threat Matrix (`TM-01` – `TM-16`)

| ID | STRIDE | Boundary / Asset | Threat Scenario | Concrete Mitigation | Verifying CI Check / Test |
|---|---|---|---|---|---|
| `TM-01` | Elevation of Privilege | TB-1 / Tauri Capabilities | Compromised WebView invokes `shell:allow-open` or spawns arbitrary OS commands via broad Tauri capabilities. | Removed `tauri-plugin-shell` from Rust/npm; restricted `src-tauri/capabilities/default.json` strictly to `["core:default", "updater:default", "process:default"]` with zero shell, filesystem, or wildcard HTTP permissions. | `tools/desktop_security_audit.py`, `tools/security_policy_check.py` |
| `TM-02` | Tampering / Info Disclosure | TB-1 / WebView DOM & CSP | Stored XSS or inline script injection steals workspace secrets or exfiltrates data to arbitrary external hosts. | Strict CSP in `src-tauri/tauri.conf.json` (`script-src 'self'`, `connect-src 'self' ipc: http://ipc.localhost`, `object-src 'none'`, `frame-ancestors 'none'`); external Google Fonts and inline script removed from `index.html` (`public/theme-init.js`). | `tools/verify_webview_security.py`, `tools/desktop_security_audit.py`, OWASP ZAP DAST |
| `TM-03` | Tampering / EoP | TB-2 / Audit Export Path (`export_audit_log`, `--audit-export`) | Attacker supplies `../`, NUL bytes, relative paths, executable extensions (`.sh`/`.exe`), or a symlink to overwrite sensitive local files. | `validate_audit_export_path` enforces absolute path, no NUL/`..`, extension allowlist (`jsonl`, `json`, `log`, `txt`, `eflow`), existing parent dir, non-directory, and `symlink_metadata` non-symlink check; CLI runner delegates to it. | `audit_cmd::tests::*`, `tools/verify_cli_security.py`, `fuzz_cli_and_paths` |
| `TM-04` | Tampering | TB-2 / Flow & Snapshot Paths | Path traversal via `save_flow`/`load_flow` or `load_flow_snapshot`/`delete_flow_snapshot` reads or clobbers files outside workspace/history. | `validate_flow_path` rejects relative paths, `..`, and non-`.eflow` extensions; `sanitize_id` strictly allows `[A-Za-z0-9_-]`. | `flow_cmd::tests::*`, `history_cmd::tests::*`, `fuzz_cli_and_paths` |
| `TM-05` | Denial of Service | TB-2 / `.eflow` & JSON Flow Loader | Malicious multi-gigabyte `.eflow` or JSON file exhausts host RAM before validation. | `MAX_FLOW_FILE_BYTES` (16 MiB) enforced via `fs::metadata().len()` prior to `fs::read` in `FlowStorage::load_from_file`, `load_workspace`, `cli::runner::load_flow_from_disk`, and inside `decode_flow`. | `flow_storage::tests::test_decode_flow_rejects_oversized_*`, `tools/verify_cli_security.py`, `fuzz_flow_binary` |
| `TM-06` | Tampering | TB-2 / `.eflow` Container Integrity | Attacker modifies ciphertext, header magic, format version, or nonce in a shared `.eflow` file to inject rogue firmware blocks. | AES-256-GCM authenticated decryption in `FlowStorage::decode_flow` rejects any tampered tag, header, version, or truncated input before JSON deserialization. | `flow_storage::tests::test_tampered_binary_fails_authentication`, `fuzz_flow_binary` |
| `TM-07` | Repudiation / Tampering | TB-2 / Audit Journal (`audit_journal.jsonl`) | Local adversary edits, truncates, or appends malformed JSON lines to `audit_journal.jsonl` to erase flashing history silently. | `verify_journal_lines` parses every non-empty line, counts any unparseable/corrupt line or invalid HMAC-SHA256 signature as `tampered += 1`, and returns `is_valid = false` (CLI exit code `1`). | `audit::tests::test_verify_journal_lines_detects_corrupted_jsonl`, `fuzz_audit_event` |
| `TM-08` | Information Disclosure | TB-2 / Multi-User Host Files | Other local OS users read `.platform_key`, `workspace.eflow`, or `audit_journal.jsonl` containing Wi-Fi/MQTT secrets or activity records. | POSIX `0o600` mode enforced on creation and update in `get_or_create_platform_key`, `save_workspace`, and `AuditLogger::append_event`; NTFS per-user `%APPDATA%` ACLs verified during release security checks. | `flow_storage::tests::test_dynamic_platform_key_roundtrip`, `SECURITY.md` |
| `TM-09` | Tampering / EoP | TB-3 / `arduino-cli`, FQBN & Serial Flashing | Shell metacharacters, crafted `target_id`, or arbitrary upload baud rates inject arguments into `arduino-cli`; temporary sketch directories leak credentials. | Unified static allowlist in `src-tauri/src/flasher/fqbn.rs` (`resolve_target_fqbn`) maps only known targets (`esp32`, `esp32s3`, `esp32c3`, `esp32c6`, `esp8266`, `rp2040`, `stm32f401`) and per-family baud allowlists (`9600..=921600` ESP8266; `9600..=2000000` ESP32 family) with zero fallback to default target, direct `Command::new` argv invocation (no `sh -c`/`cmd /C`), RAII `TempWorkspaceGuard` cleanup, and allowlisted core auto-install URLs. | `flasher::fqbn::tests::*`, Semgrep SAST (`.semgrep/embedded.yml`), `SECURITY.md` |
| `TM-10` | Tampering | TB-4 / Installer & Code Signing | MitM modifies Windows Authenticode timestamp requests over plaintext HTTP or ships unhardened native binaries without ASLR/NX/RELRO. | `bundle.windows.timestampUrl` upgraded to `https://timestamp.digicert.com`; `[profile.release]` strips symbols (`strip = true`, `lto = "thin"`, `panic = "unwind"`); ELF/PE hardening verified in CI. | `tools/verify_binary_hardening.py`, `tools/desktop_security_audit.py` |
| `TM-11` | Spoofing / Supply Chain | TB-5 / Dependencies & Secrets | Vulnerable/yanked crates, malicious git dependencies, or accidentally committed keys enter release builds. | Pinned CI images & tools, full-history `gitleaks` (`fetch-depth: 0`), `cargo-audit --deny warnings`, `cargo-deny` (`crates.io` only, Apache-2.0 compatible license allowlist, no wildcards), `npm audit`, and 4-file exception parity check. | `.github/workflows/ci.yml`, `tools/security_ci_policy.py` |
| `TM-12` | Denial of Service | TB-2 / Graph Validation Parser | Deeply nested subflows, pathological graph JSON, or malformed CLI flags trigger panics or unbounded crashes. | `panic = "unwind"` release profile and 4 continuous `libFuzzer` targets (`fuzz_flow_binary`, `fuzz_flow_graph_validator`, `fuzz_audit_event`, `fuzz_cli_and_paths`) with seed corpora. | `pentest-fuzz` (`tools/run_fuzz_smoke.sh`) |
| `TM-13` | Tampering / Spoofing / EoP | TB-4 & TB-5 / OTA Auto-Updater & CI Signing | MitM tampers with `latest.json` or installer downloads, a mismatched signing key breaks or spoofs updates, static CI signing secrets leak, or malicious release notes trigger XSS in the update modal. | Strict HTTPS-only updater endpoint (`https://github.com/hawfinchtechnologies/embedded-flow-studio/releases/latest/download/latest.json`) fetched inside Rust via `rustls` (WebView CSP untouched), mandatory Ed25519 Minisign signature + keynum parity validation (`tools/ota_manifest.py`, fail-closed `--require-signatures`), signing keys stored solely in GitHub Actions Secrets (`TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`), escaped React text rendering for release notes (zero `dangerouslySetInnerHTML`), and OS-mediated installer elevation (`msiexec` / `pkexec`). | `tools/test_downloads_page.py`, `src/test/updater.test.tsx`, `tools/desktop_security_audit.py` |
| `TM-14` | Spoofing / Info Disclosure | TB-3 / Generated Firmware TLS (`mqtt_tls`) | Generated ESP32-family or ESP8266 firmware skips TLS certificate validation (`setInsecure()`), allowing MitM interception of broker telemetry and credentials, or fails X.509 date checks on ESP8266. | `mqtt_tls` enforces pinned Root CA verification across all 5 ESP targets (`setCACert` on mbedTLS for `esp32*`; `BearSSL::X509List` + `setTrustAnchors` + `configTime()` NTP sync + `setBufferSizes(1024, 1024)` on `esp8266`) with optional mTLS and compile-time XOR secret obfuscation parity; zero `setInsecure()` calls emitted. | `src/test/codegen_esp32_family.test.ts`, `src/test/codegen_esp8266.test.ts`, `tools/verify_esp_cpp_compile.py` |
| `TM-15` | Tampering / Spoofing | TB-3 / Device HTTP(S) OTA (`ota_update`) | Plaintext HTTP firmware downloads or unauthenticated HTTPS OTA endpoints allow on-path adversaries to flash malicious binaries onto deployed microcontrollers. | `ota_update` supports pinned PEM Root CA verification for HTTPS OTA across ESP32-family (`HTTPUpdate`) and ESP8266 (`ESP8266httpUpdate` + BearSSL `X509List` + NTP) via `OtaUpdateNode.tsx`, while `GraphValidator` emits an explicit security warning whenever plaintext `http://` OTA URLs are configured. | `validator_esp_tests.rs`, `validator_esp8266_tests.rs`, `src/test/codegen_esp8266.test.ts`, `src/test/esp_family_ui.test.tsx` |
| `TM-16` | Denial of Service / Safety | TB-2 & TB-3 / Hardware Pin Safety Guards | Flows or nested subflows target internal SPI flash pins, native USB D+/D- pins, or ESP32-S3 Octal PSRAM pins, causing bootloops, flash corruption, or loss of USB recovery. | `EspHardwareSpec` + `validator_esp_rules.rs` / `validator_esp8266_rules.rs` recursively validate top-level and nested subflow nodes, blocking all forbidden SPI flash pins (`6-11`, `26-32`, `12-17`, `24-30`) as `ERROR` and warning on native USB (`S3:19/20`, `C3:18/19`, `C6:12/13`), S3 Octal PSRAM (`33-37`), and strapping pins across all pin/bus fields. | `validator_slice1_tests.rs`, `validator_esp_tests.rs`, `validator_esp8266_tests.rs` |

---

## 4. Residual Risks & Review Triggers

1. **Legacy `.eflow` Key Fallback:** `FlowStorage::decode_flow` retains `LEGACY_PLATFORM_KEY` solely for backward-compatible migration of pre-`v0.6` project files; newly saved files always encrypt with the machine-unique `.platform_key`. Plan deprecation notice before `v1.0`.
2. **Local `arduino-cli` Library Auto-Install:** `FlasherService::resolve_and_install_libraries` installs known allowlisted library names from `REQUIRED_LIBRARY_HEADERS` via `arduino-cli lib install`. Air-gapped deployments must pre-populate the Arduino library cache.
3. **Mandatory Re-Review Triggers:** Any new Tauri IPC command, Tauri plugin/capability addition, network listener, authentication/crypto change, or installer format change requires updating Section 2 and Section 3 before merge.
