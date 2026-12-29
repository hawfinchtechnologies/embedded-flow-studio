use crate::core::{FlowGraph, GraphValidator, ValidationReport};
use crate::flasher::{FlashProgress, FlashRequest, FlasherService};
use crate::logging::broadcast_log;
use crate::targets::TargetRegistry;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};

#[tauri::command]
pub async fn validate_flow(
    graph: FlowGraph,
    registry: State<'_, Arc<TargetRegistry>>,
) -> Result<ValidationReport, String> {
    broadcast_log("DEBUG", "VALIDATOR", &format!("Validating flow graph for target '{}'", graph.target_id));
    let report = GraphValidator::validate(&graph, &registry);
    if !report.is_valid {
        broadcast_log("WARN", "VALIDATOR", &format!("Validation failed with {} error(s)", report.error_count));
    } else {
        broadcast_log("INFO", "VALIDATOR", "Validation passed: Flow graph is hardware-compatible");
    }
    Ok(report)
}

pub fn validate_flash_request(
    req: &FlashRequest,
) -> Result<crate::flasher::fqbn::TargetFqbn, String> {
    let fqbn = crate::flasher::fqbn::resolve_target_fqbn(&req.target_id, req.baud_rate)
        .map_err(|e| e.to_string())?;
    if req.port_path.trim().is_empty() {
        return Err(
            "No hardware serial port selected. Please connect and select a device before flashing."
                .into(),
        );
    }
    if let Some(files) = req.files.as_deref() {
        crate::flasher::workspace::validate_sketch_files(files)?;
    }
    Ok(fqbn)
}

#[tauri::command]
pub async fn flash_flow(
    app: AppHandle,
    req: FlashRequest,
) -> Result<(), String> {
    if let Err(msg) = validate_flash_request(&req) {
        broadcast_log("ERROR", "FLASHER", &msg);
        let _ = app.emit(
            "flash-progress",
            FlashProgress {
                percentage: 0,
                step: "VALIDATION_ERROR".into(),
                detail: msg.clone(),
                is_complete: true,
                error: Some(msg.clone()),
            },
        );
        return Err(msg);
    }

    tokio::spawn(async move {
        if let Err(e) = FlasherService::execute_flash(&app, req).await {
            broadcast_log("ERROR", "FLASHER", &format!("Flash failed: {}", e));
        }
    });
    Ok(())
}

pub fn validate_flow_path(path_str: &str, require_parent_dir: bool) -> Result<std::path::PathBuf, String> {
    let path = std::path::PathBuf::from(path_str);
    if !path.is_absolute() {
        return Err("Flow file path must be an absolute path".to_string());
    }
    // Reject any directory traversal components (..)
    for component in path.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err("Directory traversal ('..') is not permitted".to_string());
        }
    }
    // Validate file extension
    if path.extension().is_none_or(|ext| ext != "eflow") {
        return Err("Flow project file must have an '.eflow' extension".to_string());
    }
    if require_parent_dir {
        if let Some(parent) = path.parent() {
            if !parent.exists() || !parent.is_dir() {
                return Err(format!("Parent directory does not exist: {}", parent.display()));
            }
        }
    }
    Ok(path)
}

#[tauri::command]
pub async fn save_flow(
    graph: FlowGraph,
    file_path: Option<String>,
) -> Result<String, String> {
    let saved_path = if let Some(ref path_str) = file_path {
        let path = validate_flow_path(path_str, true)?;
        crate::core::FlowStorage::save_to_file(&graph, &path)
            .map_err(|e| e.to_string())?;
        path.to_string_lossy().to_string()
    } else {
        let path = crate::core::FlowStorage::save_workspace(&graph)
            .map_err(|e| e.to_string())?;
        path.to_string_lossy().to_string()
    };
    let snap_label = if let Some(ref p) = file_path {
        std::path::Path::new(p)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "Saved Flow".to_string())
    } else {
        "Auto-Save".to_string()
    };
    let _ = crate::commands::history_cmd::save_snapshot_internal(&graph, Some(snap_label));
    let _ = crate::core::AuditLogger::append_event(
        "save",
        "operator",
        serde_json::json!({
            "path": saved_path,
            "nodeCount": graph.nodes.len(),
            "edgeCount": graph.edges.len(),
            "targetId": graph.target_id,
            "isLocked": graph.is_locked.unwrap_or(false),
        }),
    );
    broadcast_log("INFO", "STORAGE", &format!("Persisted flow into encrypted binary container: {}", saved_path));
    Ok(saved_path)
}

#[tauri::command]
pub async fn load_flow(
    file_path: Option<String>,
) -> Result<Option<FlowGraph>, String> {
    let result = if let Some(path_str) = file_path {
        let path = validate_flow_path(&path_str, false)?;
        if !path.is_file() {
            return Err(format!("File does not exist: {}", path.display()));
        }
        let graph = crate::core::FlowStorage::load_from_file(&path)
            .map_err(|e| e.to_string())?;
        broadcast_log("INFO", "STORAGE", &format!("Decrypted and loaded flow from binary file: {}", path.display()));
        Some(graph)
    } else {
        let maybe_graph = crate::core::FlowStorage::load_workspace()
            .map_err(|e| e.to_string())?;
        if maybe_graph.is_some() {
            broadcast_log("INFO", "STORAGE", "Restored active workspace from encrypted binary container");
        }
        maybe_graph
    };
    Ok(result)
}

#[tauri::command]
pub async fn pick_open_flow_file() -> Result<Option<String>, String> {
    let file = rfd::AsyncFileDialog::new()
        .add_filter("Embedded Flow (.eflow)", &["eflow"])
        .set_title("Open Embedded Flow")
        .pick_file()
        .await;
    Ok(file.map(|f| f.path().to_string_lossy().to_string()))
}

#[tauri::command]
pub async fn pick_save_flow_file(default_name: Option<String>) -> Result<Option<String>, String> {
    let mut dialog = rfd::AsyncFileDialog::new()
        .add_filter("Embedded Flow (.eflow)", &["eflow"])
        .set_title("Save Embedded Flow As");

    if let Some(ref name) = default_name {
        let file_name = if name.ends_with(".eflow") {
            name.clone()
        } else {
            format!("{name}.eflow")
        };
        dialog = dialog.set_file_name(&file_name);
    } else {
        dialog = dialog.set_file_name("FlowProject.eflow");
    }

    let file = dialog.save_file().await;
    Ok(file.map(|f| f.path().to_string_lossy().to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_flow_path_valid() {
        let temp_dir = tempfile::tempdir().expect("create temp test dir");
        let valid_path = temp_dir.path().join("test_project.eflow");
        let result = validate_flow_path(valid_path.to_str().unwrap(), true);
        assert!(result.is_ok());
    }

    #[test]
    fn test_validate_flow_path_relative_rejected() {
        let result = validate_flow_path("relative/path/test.eflow", false);
        assert!(result.is_err());
        assert_eq!(result.unwrap_err(), "Flow file path must be an absolute path");
    }

    #[test]
    fn test_validate_flow_path_traversal_rejected() {
        let temp_dir = tempfile::tempdir().expect("create temp test dir");
        let traversal_path = format!("{}/../etc/passwd.eflow", temp_dir.path().display());
        let result = validate_flow_path(&traversal_path, false);
        assert!(result.is_err());
        assert_eq!(result.unwrap_err(), "Directory traversal ('..') is not permitted");
    }

    #[test]
    fn test_validate_flow_path_invalid_extension() {
        let temp_dir = tempfile::tempdir().expect("create temp test dir");
        let invalid_ext = temp_dir.path().join("test_project.json");
        let result = validate_flow_path(invalid_ext.to_str().unwrap(), false);
        assert!(result.is_err());
        assert_eq!(result.unwrap_err(), "Flow project file must have an '.eflow' extension");
    }

    #[test]
    fn test_validate_flow_path_nonexistent_parent() {
        let nonexistent = if cfg!(windows) {
            "C:\\nonexistent_dir_12345\\test.eflow"
        } else {
            "/nonexistent_dir_12345/test.eflow"
        };
        let result = validate_flow_path(nonexistent, true);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Parent directory does not exist"));
    }

    fn sample_flash_req(target_id: &str, port_path: &str, baud_rate: u32) -> FlashRequest {
        FlashRequest {
            port_path: port_path.into(),
            target_id: target_id.into(),
            baud_rate,
            erase_all: false,
            source_code: Some("void setup(){} void loop(){}".into()),
            files: None,
        }
    }

    #[test]
    fn test_validate_flash_request_rejects_missing_target_and_bad_inputs() {
        for empty_target in ["", "   "] {
            let err = validate_flash_request(&sample_flash_req(empty_target, "/dev/ttyUSB0", 115200))
                .unwrap_err();
            assert!(err.contains("No Target Silicon selected"), "unexpected err: {err}");
        }
        assert!(validate_flash_request(&sample_flash_req("bad; rm -rf /", "/dev/ttyUSB0", 115200)).is_err());
        assert!(validate_flash_request(&sample_flash_req("esp32", "/dev/ttyUSB0", 12345)).is_err());
        let port_err = validate_flash_request(&sample_flash_req("esp32", "   ", 115200)).unwrap_err();
        assert!(port_err.contains("No hardware serial port selected"));
    }

    #[test]
    fn test_validate_flash_request_accepts_all_seven_supported_targets() {
        for target in ["esp32", "esp32s3", "esp32c3", "esp32c6", "esp8266", "rp2040", "stm32f401"] {
            let fqbn = validate_flash_request(&sample_flash_req(target, "/dev/ttyUSB0", 115200))
                .unwrap_or_else(|e| panic!("expected valid target '{target}', got: {e}"));
            assert_eq!(fqbn.target_id, target);
        }
    }

    #[test]
    fn test_validate_flash_request_rejects_traversal_sketch_files() {
        let mut req = sample_flash_req("esp32", "/dev/ttyUSB0", 115200);
        req.files = Some(vec![crate::flasher::SketchFile {
            path: "../escape.h".into(),
            content: "#pragma once\n".into(),
        }]);
        assert!(validate_flash_request(&req).is_err());

        req.files = Some(vec![crate::flasher::SketchFile {
            path: "pins.h".into(),
            content: "#pragma once\n".into(),
        }]);
        assert!(validate_flash_request(&req).is_ok());
    }
}
