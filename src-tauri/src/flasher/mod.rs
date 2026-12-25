pub mod fqbn;
pub mod models;

use crate::error::{AppError, AppResult};
use crate::logging::broadcast_log;
pub use models::*;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::Emitter;

pub(crate) fn create_sketch_workspace(prefix: &str, code: &str) -> std::io::Result<(tempfile::TempDir, PathBuf)> {
    let mut builder = tempfile::Builder::new();
    builder.prefix(prefix);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        builder.permissions(fs::Permissions::from_mode(0o700));
    }
    let dir = builder.tempdir()?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o700))?;
    }
    let sketch_name = dir
        .path()
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .ok_or_else(|| std::io::Error::other("Temporary sketch directory has no file name"))?;
    let ino_path = dir.path().join(format!("{sketch_name}.ino"));
    fs::write(&ino_path, code)?;
    Ok((dir, ino_path))
}

const REQUIRED_LIBRARY_HEADERS: &[(&str, &str)] = &[
    ("<PubSubClient.h>", "PubSubClient"),
    ("<ArduinoJson.h>", "ArduinoJson"),
    ("<DHT.h>", "DHT sensor library"),
    ("<Adafruit_Sensor.h>", "Adafruit Unified Sensor"),
    ("<Adafruit_GFX.h>", "Adafruit GFX Library"),
    ("<Adafruit_SSD1306.h>", "Adafruit SSD1306"),
    ("<Adafruit_BMP280.h>", "Adafruit BMP280 Library"),
    ("<Adafruit_BMP3XX.h>", "Adafruit BMP3XX Library"),
    ("<Adafruit_SHT31.h>", "Adafruit SHT31 Library"),
    ("<Adafruit_MPU6050.h>", "Adafruit MPU6050"),
    ("<Adafruit_INA219.h>", "Adafruit INA219"),
    ("<Adafruit_VL53L0X.h>", "Adafruit VL53L0X"),
    ("<ModbusMaster.h>", "ModbusMaster"),
    ("<LoRa.h>", "LoRa"),
];

pub struct FlasherService;

impl FlasherService {
    pub async fn execute_flash<R: tauri::Runtime>(
        app_handle: &tauri::AppHandle<R>,
        req: FlashRequest,
    ) -> AppResult<()> {
        broadcast_log(
            "INFO",
            "FLASHER",
            &format!("Initiating firmware flash on port {} @ {} baud", req.port_path, req.baud_rate),
        );

        let emit_step = |pct: u8, step: &str, detail: &str| {
            let progress = FlashProgress {
                percentage: pct,
                step: step.into(),
                detail: detail.into(),
                is_complete: pct >= 100,
                error: None,
            };
            let _ = app_handle.emit("flash-progress", &progress);
            broadcast_log("INFO", "FLASHER", &format!("[{}%] {}: {}", pct, step, detail));
        };

        let emit_error = |step: &str, detail: &str| {
            let progress = FlashProgress {
                percentage: 0,
                step: step.into(),
                detail: detail.into(),
                is_complete: true,
                error: Some(detail.into()),
            };
            let _ = app_handle.emit("flash-progress", &progress);
            broadcast_log("ERROR", "FLASHER", detail);
        };

        // Validate target_id and baud_rate strictly against the static allowlist before port checks
        let resolved = match fqbn::resolve_target_fqbn(&req.target_id, req.baud_rate) {
            Ok(r) => r,
            Err(err) => {
                let msg = err.to_string();
                emit_error("VALIDATION_ERROR", &msg);
                return Err(err);
            }
        };

        let port_exists = if cfg!(target_os = "windows") {
            req.port_path.to_uppercase().starts_with("COM") || req.port_path.starts_with(r"\\.\")
        } else {
            Path::new(&req.port_path).exists()
        };

        if !port_exists {
            let err_msg = format!("Port path '{}' does not exist. Check physical USB connection.", req.port_path);
            emit_error("FAILED", &err_msg);
            return Err(AppError::Serial {
                port: req.port_path,
                reason: "Device node not found in OS filesystem".into(),
            });
        }

        // Check for local compiler
        let cli_path = Self::find_arduino_cli();

        if let (Some(cli), Some(code)) = (cli_path, req.source_code.as_ref()) {
            // Step 1: Prepare sketch workspace
            emit_step(10, "PREPARING", "Writing generated flow source into temporary build workspace...");
            let (sketch_tempdir, _ino_path) = match create_sketch_workspace("efs_build_", code) {
                Ok(pair) => pair,
                Err(e) => {
                    let msg = format!("Failed creating sketch workspace: {e}");
                    emit_error("FAILED", &msg);
                    return Err(AppError::Io(e));
                }
            };
            let sketch_dir_str = sketch_tempdir.path().to_string_lossy().to_string();

            // Step 2: Ensure board core & block libraries are installed
            let cli_str = cli.to_string_lossy().to_string();
            if let Err(err) = fqbn::ensure_target_core_installed(&cli_str, &resolved, &emit_step) {
                let msg = err.to_string();
                emit_error("CORE_INSTALL_ERROR", &msg);
                return Err(err);
            }
            Self::resolve_and_install_libraries(&cli, code, &emit_step);

            // Step 3: Compile
            emit_step(35, "COMPILING", &format!("Compiling firmware for target '{}'...", req.target_id));
            let compile_out = Command::new(&cli)
                .args(["compile", "--fqbn", resolved.compile_fqbn, &sketch_dir_str])
                .output();

            match compile_out {
                Ok(out) if out.status.success() => {
                    broadcast_log("INFO", "FLASHER", "Compilation succeeded with 0 errors!");
                }
                Ok(out) => {
                    let stderr = String::from_utf8_lossy(&out.stderr).to_string();
                    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
                    let err_detail = if !stderr.trim().is_empty() { stderr } else { stdout };
                    let msg = format!("Compilation failed: {}", err_detail.trim());
                    emit_error("COMPILE_ERROR", &msg);
                    return Err(AppError::Validation(msg));
                }
                Err(e) => {
                    let msg = format!("Failed executing compiler binary: {e}");
                    emit_error("EXEC_ERROR", &msg);
                    return Err(AppError::Io(e));
                }
            }

            // Step 4: Flash / Upload to bare-metal
            emit_step(65, "UPLOADING", &format!("Writing compiled binary to {} on port {}...", req.target_id, req.port_path));
            let upload_out = Command::new(&cli)
                .args([
                    "upload",
                    "-p",
                    &req.port_path,
                    "--fqbn",
                    &resolved.upload_fqbn,
                    &sketch_dir_str,
                ])
                .output();

            match upload_out {
                Ok(out) if out.status.success() => {
                    emit_step(100, "COMPLETE", &format!("Firmware flashed to physical {} successfully! Target is running.", req.target_id));
                    broadcast_log("INFO", "FLASHER", &format!("Target {} silicon flash complete. Booting telemetry runtime.", req.target_id));
                    let _ = crate::core::AuditLogger::append_event(
                        "flash",
                        "operator",
                        serde_json::json!({
                            "target": req.target_id,
                            "port": req.port_path,
                            "baud": req.baud_rate,
                            "success": true,
                            "codeSize": code.len(),
                        }),
                    );
                    Ok(())
                }
                Ok(out) => {
                    let stderr = String::from_utf8_lossy(&out.stderr).to_string();
                    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
                    let err_detail = if !stderr.trim().is_empty() { stderr } else { stdout };
                    let msg = format!("Upload failed: {}", err_detail.trim());
                    emit_error("UPLOAD_ERROR", &msg);
                    let _ = crate::core::AuditLogger::append_event(
                        "flash",
                        "operator",
                        serde_json::json!({
                            "target": req.target_id,
                            "port": req.port_path,
                            "baud": req.baud_rate,
                            "success": false,
                            "error": &msg,
                        }),
                    );
                    Err(AppError::Serial {
                        port: req.port_path,
                        reason: msg,
                    })
                }
                Err(e) => {
                    let msg = format!("Failed executing flasher: {e}");
                    emit_error("EXEC_ERROR", &msg);
                    let _ = crate::core::AuditLogger::append_event(
                        "flash",
                        "operator",
                        serde_json::json!({
                            "target": req.target_id,
                            "port": req.port_path,
                            "baud": req.baud_rate,
                            "success": false,
                            "error": &msg,
                        }),
                    );
                    Err(AppError::Io(e))
                }
            }
        } else {
            // Fallback simulated progress if no compiler installed
            emit_step(10, "SIMULATION", "No local compiler detected. Simulating bootloader handshake...");
            tokio::time::sleep(std::time::Duration::from_millis(400)).await;
            emit_step(50, "SIMULATION", "Simulating partition and app image write...");
            tokio::time::sleep(std::time::Duration::from_millis(500)).await;
            emit_step(100, "COMPLETE", "Simulated flash sequence complete.");
            broadcast_log("WARN", "FLASHER", "Flashing simulated. Install arduino-cli or copy code from 'Firmware Code' to burn to real silicon.");
            let _ = crate::core::AuditLogger::append_event(
                "flash",
                "operator",
                serde_json::json!({
                    "target": req.target_id,
                    "port": req.port_path,
                    "baud": req.baud_rate,
                    "simulated": true,
                    "success": true,
                }),
            );
            Ok(())
        }
    }

    /// Automatically scans generated sketch source code for library requirements and installs them.
    fn resolve_and_install_libraries<F>(cli: &Path, code: &str, emit_step: &F)
    where
        F: Fn(u8, &str, &str),
    {
        let required_libs: Vec<&str> = REQUIRED_LIBRARY_HEADERS
            .iter()
            .filter(|(header, _)| code.contains(header))
            .map(|(_, lib)| *lib)
            .collect();

        if required_libs.is_empty() {
            return;
        }

        // Query installed libraries to avoid re-installing
        let list_output = Command::new(cli).args(["lib", "list"]).output();
        let installed_list = list_output
            .ok()
            .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
            .unwrap_or_default();

        for lib in required_libs {
            if !installed_list.contains(lib) {
                emit_step(25, "DEPENDENCY_INSTALL", &format!("Auto-installing block library '{lib}'..."));
                broadcast_log("INFO", "FLASHER", &format!("Installing missing embedded library '{lib}' into studio environment..."));

                let _ = Command::new(cli).args(["lib", "install", lib]).output();
            }
        }
    }

    pub(crate) fn find_arduino_cli() -> Option<PathBuf> {
        let exe_name = if cfg!(target_os = "windows") { "arduino-cli.exe" } else { "arduino-cli" };
        if Command::new(exe_name).arg("version").output().is_ok() {
            return Some(PathBuf::from(exe_name));
        }

        let mut candidates = vec![
            // macOS
            PathBuf::from("/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli"),
            PathBuf::from("/opt/homebrew/bin/arduino-cli"),
            PathBuf::from("/usr/local/bin/arduino-cli"),
            // Linux
            PathBuf::from("/usr/bin/arduino-cli"),
        ];

        if let Some(home) = dirs::home_dir() {
            candidates.push(home.join(".local/bin/arduino-cli"));
            candidates.push(home.join("bin/arduino-cli"));
        }

        // Windows
        if let Some(local_data) = dirs::data_local_dir() {
            candidates.push(local_data.join(r"Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"));
            candidates.push(local_data.join(r"Arduino15\arduino-cli.exe"));
        }
        candidates.push(PathBuf::from(r"C:\Program Files\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"));
        candidates.push(PathBuf::from(r"C:\Program Files (x86)\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"));

        candidates.into_iter().find(|p| p.exists())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_create_sketch_workspace_is_unique_and_cleaned_up() {
        let (ws1, ino1) = create_sketch_workspace("efs_test_", "void setup(){}\n").unwrap();
        let (ws2, ino2) = create_sketch_workspace("efs_test_", "void setup(){}\n").unwrap();
        let p1 = ws1.path().to_path_buf();
        assert_ne!(ws1.path(), ws2.path());
        assert_eq!(ino1.file_stem(), ws1.path().file_name());
        assert_eq!(fs::read_to_string(&ino1).unwrap(), "void setup(){}\n");
        assert!(ino2.is_file());
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(&p1).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o700, "temp sketch dir must be owner-only (0700)");
        }
        drop(ws1);
        assert!(!p1.exists(), "temp sketch dir must be removed on drop");
    }
}
