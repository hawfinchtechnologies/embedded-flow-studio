use crate::error::{AppError, AppResult};
use crate::logging::broadcast_log;
use std::process::Command;

pub const ESP32_CORE_ID: &str = "esp32:esp32";
pub const ESP8266_CORE_ID: &str = "esp8266:esp8266";
pub const ESP32_PACKAGE_INDEX_URL: &str =
    "https://espressif.github.io/arduino-esp32/package_esp32_index.json";
pub const ESP8266_PACKAGE_INDEX_URL: &str =
    "https://arduino.esp8266.com/stable/package_esp8266com_index.json";

pub const ESP32_ALLOWED_BAUDS: &[u32] = &[
    9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600, 1500000, 2000000,
];
pub const ESP8266_ALLOWED_BAUDS: &[u32] = &[
    9600, 19200, 38400, 57600, 74880, 115200, 230400, 460800, 921600,
];
pub const GENERIC_ALLOWED_BAUDS: &[u32] =
    &[9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600];

/// Resolved, allowlisted board FQBN and core metadata for compile/upload pipelines.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TargetFqbn {
    pub target_id: &'static str,
    pub compile_fqbn: &'static str,
    pub upload_fqbn: String,
    pub core_id: &'static str,
    pub package_index_url: Option<&'static str>,
    pub min_core_note: Option<&'static str>,
}

fn validate_baud(target_id: &str, baud_rate: u32, allowed: &[u32]) -> AppResult<u32> {
    let effective = if baud_rate == 0 { 115200 } else { baud_rate };
    if allowed.contains(&effective) {
        Ok(effective)
    } else {
        Err(AppError::Validation(format!(
            "Unsupported baud rate {} for target '{}'. Allowed rates: {:?}.",
            baud_rate, target_id, allowed
        )))
    }
}

fn build_esp32_fqbn(
    target_id: &'static str,
    compile_fqbn: &'static str,
    upload_prefix: &str,
    baud_rate: u32,
    min_core_note: Option<&'static str>,
) -> AppResult<TargetFqbn> {
    let speed = validate_baud(target_id, baud_rate, ESP32_ALLOWED_BAUDS)?;
    Ok(TargetFqbn {
        target_id,
        compile_fqbn,
        upload_fqbn: format!("{upload_prefix}{speed}"),
        core_id: ESP32_CORE_ID,
        package_index_url: Some(ESP32_PACKAGE_INDEX_URL),
        min_core_note,
    })
}

/// Resolves a target ID and baud rate strictly against a static allowlist.
/// Rejects empty, whitespace, or unknown targets cleanly and never falls back to a default board.
pub fn resolve_target_fqbn(target_id: &str, baud_rate: u32) -> AppResult<TargetFqbn> {
    if target_id.trim().is_empty() {
        return Err(AppError::Validation(
            "No Target Silicon selected. Please select a Target Silicon board profile before flashing."
                .into(),
        ));
    }

    match target_id {
        "esp32" => build_esp32_fqbn(
            "esp32",
            "esp32:esp32:esp32",
            "esp32:esp32:esp32:UploadSpeed=",
            baud_rate,
            None,
        ),
        "esp32s3" => build_esp32_fqbn(
            "esp32s3",
            "esp32:esp32:esp32s3:CDCOnBoot=cdc",
            "esp32:esp32:esp32s3:CDCOnBoot=cdc,UploadSpeed=",
            baud_rate,
            None,
        ),
        "esp32c3" => build_esp32_fqbn(
            "esp32c3",
            "esp32:esp32:esp32c3:CDCOnBoot=cdc",
            "esp32:esp32:esp32c3:CDCOnBoot=cdc,UploadSpeed=",
            baud_rate,
            None,
        ),
        "esp32c6" => build_esp32_fqbn(
            "esp32c6",
            "esp32:esp32:esp32c6:CDCOnBoot=cdc",
            "esp32:esp32:esp32c6:CDCOnBoot=cdc,UploadSpeed=",
            baud_rate,
            Some(">= 3.0.0"),
        ),
        "esp8266" => {
            let speed = validate_baud(target_id, baud_rate, ESP8266_ALLOWED_BAUDS)?;
            Ok(TargetFqbn {
                target_id: "esp8266",
                compile_fqbn: "esp8266:esp8266:nodemcuv2",
                upload_fqbn: format!("esp8266:esp8266:nodemcuv2:baud={speed}"),
                core_id: ESP8266_CORE_ID,
                package_index_url: Some(ESP8266_PACKAGE_INDEX_URL),
                min_core_note: None,
            })
        }
        "rp2040" => {
            let _ = validate_baud(target_id, baud_rate, GENERIC_ALLOWED_BAUDS)?;
            Ok(TargetFqbn {
                target_id: "rp2040",
                compile_fqbn: "rp2040:rp2040:rpipico",
                upload_fqbn: "rp2040:rp2040:rpipico".to_string(),
                core_id: "rp2040:rp2040",
                package_index_url: Some(
                    "https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json",
                ),
                min_core_note: None,
            })
        }
        "stm32f401" => {
            let _ = validate_baud(target_id, baud_rate, GENERIC_ALLOWED_BAUDS)?;
            Ok(TargetFqbn {
                target_id: "stm32f401",
                compile_fqbn: "STMicroelectronics:stm32:GenF4:pnum=BLACKPILL_F401CE",
                upload_fqbn: "STMicroelectronics:stm32:GenF4:pnum=BLACKPILL_F401CE".to_string(),
                core_id: "STMicroelectronics:stm32",
                package_index_url: Some(
                    "https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json",
                ),
                min_core_note: None,
            })
        }
        _ => Err(AppError::Validation(format!(
            "Unsupported target hardware ID '{}'. Allowed targets: esp32, esp32s3, esp32c3, esp32c6, esp8266, rp2040, stm32f401.",
            target_id
        ))),
    }
}

/// Validates strict `<packager>:<arch>` core identifiers (single `:`, non-empty ASCII alphanumeric/`_`/`-` segments).
pub fn is_valid_core_id(token: &str) -> bool {
    let mut parts = token.split(':');
    let (Some(packager), Some(arch), None) = (parts.next(), parts.next(), parts.next()) else {
        return false;
    };
    let is_seg = |s: &str| {
        !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    };
    is_seg(packager) && is_seg(arch)
}

/// Parses the major version number from a semantic version string (e.g., `"2.0.17"` -> `Some(2)`).
pub fn parse_semver_major(version: &str) -> Option<u32> {
    let trimmed = version.trim().trim_start_matches('v');
    let first = trimmed.split('.').next()?;
    if first.is_empty() || !first.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    first.parse::<u32>().ok()
}

/// Parses `(core_id, installed_version)` tuples from JSON or tabular `arduino-cli core list` stdout.
pub fn parse_installed_core_versions(stdout: &str) -> Vec<(String, Option<String>)> {
    let trimmed = stdout.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    let mut cores: Vec<(String, Option<String>)> = Vec::new();

    if trimmed.starts_with('{') || trimmed.starts_with('[') {
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) {
            let items = val
                .as_array()
                .or_else(|| val.get("platforms").and_then(|p| p.as_array()));
            if let Some(entries) = items {
                for entry in entries {
                    if let Some(id) = entry.get("id").and_then(|v| v.as_str()).map(str::trim) {
                        if is_valid_core_id(id) && !cores.iter().any(|(c, _)| c == id) {
                            let ver = entry
                                .get("installed_version")
                                .or_else(|| entry.get("installed"))
                                .and_then(|v| v.as_str())
                                .map(str::trim)
                                .filter(|s| !s.is_empty())
                                .map(str::to_string);
                            cores.push((id.to_string(), ver));
                        }
                    }
                }
            }
            return cores;
        }
    }

    for line in trimmed.lines().map(str::trim) {
        if line.is_empty()
            || line.starts_with("ID ")
            || line.eq_ignore_ascii_case("ID")
            || line.starts_with("No platforms installed")
        {
            continue;
        }
        let mut cols = line.split_whitespace();
        if let Some(first_col) = cols.next() {
            if is_valid_core_id(first_col) && !cores.iter().any(|(c, _)| c == first_col) {
                let ver = cols
                    .next()
                    .filter(|s| parse_semver_major(s).is_some())
                    .map(str::to_string);
                cores.push((first_col.to_string(), ver));
            }
        }
    }
    cores
}

/// Parses installed platform core IDs from JSON or tabular `arduino-cli core list` stdout.
pub fn parse_installed_cores(stdout: &str) -> Vec<String> {
    parse_installed_core_versions(stdout)
        .into_iter()
        .map(|(id, _)| id)
        .collect()
}

/// Queries `arduino-cli core list` directly via process arguments (no shell) and returns `(id, version)`.
pub fn list_installed_core_versions(cli: &str) -> Vec<(String, Option<String>)> {
    match Command::new(cli).args(["core", "list"]).output() {
        Ok(out) if out.status.success() => {
            parse_installed_core_versions(&String::from_utf8_lossy(&out.stdout))
        }
        _ => Vec::new(),
    }
}

/// Queries `arduino-cli core list` directly via process arguments (no shell).
pub fn list_installed_cores(cli: &str) -> Vec<String> {
    list_installed_core_versions(cli)
        .into_iter()
        .map(|(id, _)| id)
        .collect()
}

/// Ensures the required Arduino board core is installed before compilation.
pub fn ensure_target_core_installed(
    cli: &str,
    fqbn: &TargetFqbn,
    emit_step: &impl Fn(u8, &str, &str),
) -> AppResult<()> {
    if list_installed_cores(cli).iter().any(|core| core == fqbn.core_id) {
        return Ok(());
    }

    emit_step(15, "CORE_INSTALL", &format!("Installing missing board core '{}'...", fqbn.core_id));
    broadcast_log("INFO", "FLASHER", &format!("Installing missing board core '{}'...", fqbn.core_id));

    let mut index_args = vec!["core", "update-index"];
    if let Some(url) = fqbn.package_index_url {
        index_args.extend(["--additional-urls", url]);
    }
    let index_out = Command::new(cli).args(&index_args).output()?;
    if !index_out.status.success() {
        let detail = command_error_text(&index_out.stderr, &index_out.stdout);
        return Err(AppError::Validation(format!(
            "Failed updating board index for core '{}': {}",
            fqbn.core_id, detail
        )));
    }

    let mut install_args = vec!["core", "install", fqbn.core_id];
    if let Some(url) = fqbn.package_index_url {
        install_args.extend(["--additional-urls", url]);
    }
    let install_out = Command::new(cli).args(&install_args).output()?;
    if !install_out.status.success() {
        let detail = command_error_text(&install_out.stderr, &install_out.stdout);
        let note = fqbn.min_core_note.map(|n| format!(" (requires core {n})")).unwrap_or_default();
        return Err(AppError::Validation(format!(
            "Failed installing required board core '{}'{}: {}",
            fqbn.core_id, note, detail
        )));
    }

    broadcast_log("INFO", "FLASHER", &format!("Board core '{}' installed successfully.", fqbn.core_id));
    Ok(())
}

fn command_error_text(stderr: &[u8], stdout: &[u8]) -> String {
    let err = String::from_utf8_lossy(stderr).trim().to_string();
    if !err.is_empty() { err } else { String::from_utf8_lossy(stdout).trim().to_string() }
}

#[cfg(test)]
#[path = "fqbn_tests.rs"]
mod tests;
