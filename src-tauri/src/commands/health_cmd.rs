use crate::flasher::fqbn::{
    list_installed_core_versions, parse_semver_major, ESP32_CORE_ID, ESP32_PACKAGE_INDEX_URL,
    ESP8266_CORE_ID, ESP8266_PACKAGE_INDEX_URL,
};
use serde::{Deserialize, Serialize};
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthReport {
    pub is_healthy: bool,
    pub arduino_cli_installed: bool,
    pub arduino_cli_path: Option<String>,
    pub arduino_cli_version: Option<String>,
    pub serial_permission_ok: bool,
    pub serial_groups: Vec<String>,
    pub warnings: Vec<String>,
    pub compiler_paths: Vec<String>,
    pub installed_cores: Vec<String>,
}

fn append_core_hints(installed: &[(String, Option<String>)], warnings: &mut Vec<String>) {
    match installed.iter().find(|(id, _)| id == ESP32_CORE_ID) {
        None => warnings.push(format!(
            "Board core '{ESP32_CORE_ID}' is not installed (required for ESP32, ESP32-S3, ESP32-C3, and ESP32-C6; use >= 3.0.0 for ESP32-C6). It will auto-install on flash, or run: arduino-cli core install {ESP32_CORE_ID} --additional-urls {ESP32_PACKAGE_INDEX_URL}"
        )),
        Some((_, Some(ver))) if parse_semver_major(ver).is_some_and(|major| major < 3) => {
            warnings.push(format!(
                "Installed board core '{ESP32_CORE_ID}' version {ver} is older than 3.0.0. ESP32-C6 requires {ESP32_CORE_ID} >= 3.0.0. Upgrade with: arduino-cli core upgrade {ESP32_CORE_ID} --additional-urls {ESP32_PACKAGE_INDEX_URL}"
            ));
        }
        Some(_) => {}
    }
    if !installed.iter().any(|(id, _)| id == ESP8266_CORE_ID) {
        warnings.push(format!(
            "Board core '{ESP8266_CORE_ID}' is not installed (required for ESP8266). It will auto-install on flash, or run: arduino-cli core install {ESP8266_CORE_ID} --additional-urls {ESP8266_PACKAGE_INDEX_URL}"
        ));
    }
}

#[tauri::command]
pub async fn check_system_health() -> Result<HealthReport, String> {
    let mut warnings = Vec::new();
    let mut compiler_paths = Vec::new();

    let cli_path = crate::flasher::FlasherService::find_arduino_cli();
    let arduino_cli_installed = cli_path.is_some();
    let mut arduino_cli_version = None;
    let mut cli_path_str = None;
    let mut installed_cores = Vec::new();

    if let Some(ref path) = cli_path {
        let path_string = path.to_string_lossy().to_string();
        compiler_paths.push(path_string.clone());
        cli_path_str = Some(path_string.clone());

        if let Ok(output) = Command::new(path).arg("version").output() {
            if output.status.success() {
                let ver = String::from_utf8_lossy(&output.stdout).trim().to_string();
                arduino_cli_version = Some(ver);
            }
        }

        let core_versions = list_installed_core_versions(&path_string);
        installed_cores = core_versions.iter().map(|(id, _)| id.clone()).collect();
        append_core_hints(&core_versions, &mut warnings);
    } else {
        warnings.push(
            "arduino-cli is not installed or not found in system PATH. Silicon flashing will run in simulation mode."
                .to_string(),
        );
    }

    // Check serial group permissions on Linux
    let mut serial_permission_ok = true;
    let mut serial_groups = Vec::new();

    if cfg!(target_os = "linux") {
        if let Ok(output) = Command::new("id").arg("-Gn").output() {
            if output.status.success() {
                let groups_str = String::from_utf8_lossy(&output.stdout);
                for group in groups_str.split_whitespace() {
                    let g = group.to_string();
                    if g == "dialout" || g == "uucp" || g == "plugdev" {
                        serial_groups.push(g);
                    }
                }
            }
        }

        if !serial_groups.contains(&"dialout".to_string())
            && !serial_groups.contains(&"uucp".to_string())
        {
            serial_permission_ok = false;
            warnings.push(
                "User is not in the 'dialout' or 'uucp' group. Serial port access may be restricted. Run: sudo usermod -aG dialout $USER"
                    .to_string(),
            );
        }
    }

    let is_healthy = arduino_cli_installed && serial_permission_ok;

    let _ = crate::core::AuditLogger::append_event(
        "health_check",
        "system",
        serde_json::json!({
            "isHealthy": is_healthy,
            "arduinoCliInstalled": arduino_cli_installed,
            "serialPermissionOk": serial_permission_ok,
            "installedCores": installed_cores,
            "warningCount": warnings.len(),
        }),
    );

    Ok(HealthReport {
        is_healthy,
        arduino_cli_installed,
        arduino_cli_path: cli_path_str,
        arduino_cli_version,
        serial_permission_ok,
        serial_groups,
        warnings,
        compiler_paths,
        installed_cores,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_check_system_health_runs_without_panic() {
        let report = check_system_health().await;
        assert!(report.is_ok());
        let r = report.unwrap();
        assert_eq!(r.is_healthy, r.arduino_cli_installed && r.serial_permission_ok);
    }

    #[test]
    fn test_missing_core_hints_and_esp32_c6_version_check() {
        let mut warnings = Vec::new();
        append_core_hints(&[], &mut warnings);
        assert_eq!(warnings.len(), 2);
        assert!(warnings[0].contains("esp32:esp32"));
        assert!(warnings[0].contains(">= 3.0.0"));
        assert!(warnings[1].contains("esp8266:esp8266"));

        let mut old_esp32 = Vec::new();
        append_core_hints(
            &[
                ("esp32:esp32".to_string(), Some("2.0.17".to_string())),
                ("esp8266:esp8266".to_string(), Some("3.1.2".to_string())),
            ],
            &mut old_esp32,
        );
        assert_eq!(old_esp32.len(), 1);
        assert!(old_esp32[0].contains("2.0.17"));
        assert!(old_esp32[0].contains("ESP32-C6 requires esp32:esp32 >= 3.0.0"));

        let mut partial = Vec::new();
        append_core_hints(&[("esp32:esp32".to_string(), Some("3.1.1".to_string()))], &mut partial);
        assert_eq!(partial.len(), 1);
        assert!(partial[0].contains("esp8266:esp8266"));

        let mut none_missing = Vec::new();
        append_core_hints(
            &[
                ("esp32:esp32".to_string(), Some("3.1.1".to_string())),
                ("esp8266:esp8266".to_string(), Some("3.1.2".to_string())),
            ],
            &mut none_missing,
        );
        assert!(none_missing.is_empty());
    }

    #[test]
    fn test_health_report_serializes_installed_cores_camel_case() {
        let report = HealthReport {
            is_healthy: true,
            arduino_cli_installed: true,
            arduino_cli_path: Some("/usr/local/bin/arduino-cli".into()),
            arduino_cli_version: Some("1.0.4".into()),
            serial_permission_ok: true,
            serial_groups: vec!["dialout".into()],
            warnings: vec![],
            compiler_paths: vec!["/usr/local/bin/arduino-cli".into()],
            installed_cores: vec!["esp32:esp32".into(), "esp8266:esp8266".into()],
        };
        let json = serde_json::to_value(&report).unwrap();
        assert_eq!(
            json["installedCores"],
            serde_json::json!(["esp32:esp32", "esp8266:esp8266"])
        );
    }
}
