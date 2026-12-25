# Download Embedded Flow Studio

**Version `v0.9.0`** · **Updated:** `2026-12-25` · **Hawfinch Technologies Private Limited** · **Apache-2.0**

Desktop installers for Windows (`.msi`) and Linux (`.deb`, `.rpm`) are published directly on GitHub Releases alongside checksums and third-party license notices after each release build.

- [View Published Releases](https://github.com/hawfinchtechnologies/embedded-flow-studio/releases){ .md-button .md-button--primary }
- [Printable User Manual (PDF)](assets/Embedded-Flow-Studio-User-Manual.pdf){ .md-button }
- [Full Release Notes](release-notes.md){ .md-button }
- [Third-Party License Notice](https://hawfinchtechnologies.github.io/embedded-flow-studio/THIRD_PARTY_LICENSES.html){ .md-button }

## Supported Release Packages

| Platform | Package Format | Architecture | Package File |
|---|---|---|---|
| Windows | MSI Installer (Enterprise) | `x86_64` | `Embedded-Flow-Studio-0.9.0-windows-x64.msi` |
| Linux (Debian / Ubuntu) | DEB Package | `amd64` | `Embedded-Flow-Studio-0.9.0-linux-amd64.deb` |
| Linux (Fedora / RHEL) | RPM Package | `x86_64` | `Embedded-Flow-Studio-0.9.0-linux-x86_64.rpm` |

## Installation & Verification

=== "Windows (PowerShell)"

    ```powershell
    Get-FileHash .\Embedded-Flow-Studio-0.9.0-windows-x64.msi -Algorithm SHA256
    msiexec /i .\Embedded-Flow-Studio-0.9.0-windows-x64.msi
    ```

=== "Linux (Debian / Ubuntu)"

    ```bash
    sha256sum -c SHA256SUMS.txt --ignore-missing
    sudo apt install ./Embedded-Flow-Studio-0.9.0-linux-amd64.deb
    ```

=== "Linux (Fedora / RHEL)"

    ```bash
    sha256sum -c SHA256SUMS.txt --ignore-missing
    sudo dnf install ./Embedded-Flow-Studio-0.9.0-linux-x86_64.rpm
    ```

## What's New in `v0.9.0`

- **Open-Source Release under Apache License 2.0:** Embedded Flow Studio is now openly licensed under the **Apache License, Version 2.0**, with attribution and trademark notices in `NOTICE` and updated Windows and Linux installer license notices.
- **GitHub Releases & Over-the-Air Updates:** Desktop installers, SHA-256 checksums, release manifests, and documentation are now delivered through GitHub Releases and GitHub Pages.
- **Includes All Enhancements Through 0.8.6:** All visual blocks, board profiles, simulation improvements, multi-input Modbus mapping, and ESP32-S3 serial diagnostics are included in this release.
