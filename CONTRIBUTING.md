# Contributing to Embedded Flow Studio

Thank you for your interest in contributing to **Embedded Flow Studio**!

## Code of Conduct

All contributors are expected to uphold our [Code of Conduct](CODE_OF_CONDUCT.md).

## Licensing (Inbound = Outbound)

Embedded Flow Studio is licensed under the [Apache License, Version 2.0](LICENSE).
Under Section 5 of the Apache License, Version 2.0, any contribution you intentionally
submit for inclusion in this repository is licensed under the Apache License, Version 2.0
without any additional terms or conditions.

## Prerequisites

- **Node.js** 22 LTS and `npm`
- **Rust** `1.90.0` (with `clippy` and `rustfmt`)
- **Python** 3.12+ (for tooling, verification scripts, and docs)
- **Linux system libraries** (for desktop builds):
  - Debian/Ubuntu: `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libudev-dev`, `librsvg2-dev`, `libssl-dev`, `build-essential`
- **Optional for hardware testing / C++ compile checks:** `arduino-cli` and `g++`

## Local Development Setup

```bash
npm ci
npm run tauri dev
```

For a production desktop bundle:

```bash
npm run tauri build
```

## Verification Checks Before Opening a PR

Run the same checks enforced by CI:

```bash
# TypeScript, frontend build, and unit tests
npx tsc --noEmit
npm run build
npm test

# Rust lints and tests
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --locked

# Repository policies, file length limit (<= 350 lines), and Python tool tests
python3 -B tools/check_file_length.py
python3 -B tools/test_installer_branding.py
python3 -B tools/test_downloads_page.py
python3 -B tools/security_policy_check.py
python3 -B tools/desktop_security_audit.py
python3 -B -m unittest -v tools/test_security_policy.py tools/test_desktop_security_audit.py tools/test_pentest_gates.py tools/test_set_oss_identity.py
```

## Fork & Downstream Rebranding

If you fork Embedded Flow Studio to publish releases under your own GitHub repository and
updater signing key, update the repository slug and public key references and verify zero
placeholders remain:

```bash
python3 -B tools/set_oss_identity.py --repo <ORG>/<REPO> --pubkey <BASE64_MINISIGN_PUBKEY>
python3 -B tools/check_no_placeholders.py
```

## Help Wanted: Hardware Testing

Embedded Flow Studio is under active development. ESP32-family boards have been tested on hardware, but coverage is partial. **Raspberry Pi Pico (RP2040) and STM32F401 BlackPill have not been tested on hardware yet.**

If you own one of these boards:

1. Open a starter template for your board and click **Flash**.
2. Check that the board boots and each block behaves as expected.
3. Open an issue with your board, OS, Embedded Flow Studio version, what worked, what failed, and the serial output.

Fixes for pin rules, code generation, and flashing on these boards are very welcome as pull requests.

## Engineering Guidelines

- **Modularity:** Keep every source, script, and workflow file at or below **350 lines** (enforced by `tools/check_file_length.py`).
- **Tests:** Include positive, negative, and security regression tests for new logic and bug fixes.
- **Cross-Platform Standards:** Review [docs/CROSS_PLATFORM_STANDARDS.md](docs/CROSS_PLATFORM_STANDARDS.md) and [docs/ARCHITECTURE_AND_LEARNINGS.md](docs/ARCHITECTURE_AND_LEARNINGS.md).
- **Documentation:** Update relevant user docs under `docs/` in parallel with user-facing changes.
- **No Secrets:** Never commit API keys, signing keys, tokens, or personal credentials.

## Pull Request Process

1. Fork the repository and create a branch from `main`.
2. Make minimal, well-scoped changes adhering to the guidelines above.
3. Complete the checklist in [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md).
4. Submit your pull request against `main` for review.
