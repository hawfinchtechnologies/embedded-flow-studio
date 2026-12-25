# Cross-Platform Architecture Standards

This document establishes the mandatory cross-platform invariants for **Embedded Flow Studio** across macOS, Linux, and Windows. Every new feature, command, or hardware driver must comply with these guidelines.

---

## 1. Filesystem & Path Invariants

| Problem | Anti-Pattern (Breaks on Windows/macOS) | Required Cross-Platform Pattern |
| :--- | :--- | :--- |
| **Temporary Files** | `PathBuf::from("/tmp/...")` | `std::env::temp_dir().join(format!("efs_build_{}", Uuid::new_v4()))` with `TempWorkspaceGuard` |
| **Config / App Data** | Hardcoded `~/.config/...` | `dirs::config_dir().unwrap().join("embedded-studio")` |
| **Toolchain Data** | Hardcoded `/opt/homebrew` | `dirs::data_local_dir()`, `%LOCALAPPDATA%` + PATH search |
| **Path Splitting (UI)** | `path.split("/").pop()` | `path.split(/[/\\]/).pop()` (supports both `/` and `\`) |
| **Path Separators** | String concatenation `"dir/" + file` | `Path::join()` in Rust or URL / regex normalization |

---

## 2. Serial Port & USB Discovery Invariants

| OS Target | Port Naming Scheme | Critical Rules & Edge Cases |
| :--- | :--- | :--- |
| **macOS** | `/dev/cu.*` | Never open `/dev/tty.*` (blocks awaiting DCD carrier detect). Always use Call-Out (`/dev/cu.*`) and filter out virtual audio (Bluetooth). |
| **Linux** | `/dev/ttyUSB*`, `/dev/ttyACM*` | Standard device filesystem. Ensure user has `dialout` / `uucp` group permissions. |
| **Windows** | `COM1`, `COM2`, `COM3`... | **Never check `Path::new("COMx").exists()`** (returns `false` because COM ports are Windows kernel device namespaces, not filesystem files). |

---

## 3. Toolchain & Process Execution Invariants

1. **Executable Extensions**:
   * On Windows: invoke `arduino-cli.exe` or binary with `.exe`.
   * On macOS / Linux: invoke `arduino-cli`.
   * *Best Practice*: Always check `Command::new(binary_name).arg("version")` first to leverage the user's `PATH`.
2. **Native Dialogs**:
   * Always use `rfd::AsyncFileDialog` which invokes:
     * macOS: Cocoa `NSOpenPanel` / `NSSavePanel`
     * Linux: XDG Desktop Portal / GTK Dialog
     * Windows: Win32 Common Item Dialog (`IFileDialog`)
3. **Line Endings & Character Sets**:
   * Embedded serial streaming must support configurable line endings: `\n` (LF), `\r\n` (CRLF), and `\r` (CR).
   * UTF-8 lossy conversion (`String::from_utf8_lossy`) must be used for UART byte buffers to prevent panics on non-ASCII hardware logs.

---

## 4. Pre-Flight System Diagnostics (`check_system_health`)

The desktop core exposes an IPC health check command (`check_system_health`) to verify system prerequisites:
- Confirms `arduino-cli` is discovered in PATH or local app data directories.
- Validates version string matching or exceeding `0.30.0`.
- On Linux, checks user membership in `dialout` or `uucp` groups to diagnose serial permission errors before attempting to flash.
