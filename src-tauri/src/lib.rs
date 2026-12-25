pub mod commands;
pub mod config;
pub mod core;
pub mod error;
pub mod flasher;
pub mod logging;
pub mod targets;
pub mod cli;

use commands::*;
use config::ConfigManager;
use core::SerialMonitorManager;
use logging::{broadcast_log, init_logging};
use std::sync::Arc;
use targets::TargetRegistry;
use tauri::{Emitter, Manager};

pub fn run() {
    let (mut rx_log, logger_guard) = match init_logging() {
        Ok(res) => res,
        Err(e) => {
            eprintln!("Failed to initialize logging: {e}");
            return;
        }
    };

    let config_mgr = match ConfigManager::new() {
        Ok(mgr) => Arc::new(mgr),
        Err(e) => {
            eprintln!("Failed to initialize config manager: {e}");
            return;
        }
    };

    let target_registry = Arc::new(TargetRegistry::new());
    let serial_monitor_mgr = SerialMonitorManager::new();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(logger_guard)
        .manage(config_mgr)
        .manage(target_registry)
        .manage(serial_monitor_mgr)
        .setup(|app| {
            let app_handle = app.handle().clone();

            // Background task: stream internal logs to frontend
            tauri::async_runtime::spawn(async move {
                while let Ok(entry) = rx_log.recv().await {
                    let _ = app_handle.emit("log-stream", &entry);
                }
            });

            broadcast_log("INFO", "SYSTEM", "Embedded Flow Studio Core initialized successfully");
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            scan_devices,
            get_config,
            update_config,
            list_targets,
            list_capabilities,
            validate_flow,
            flash_flow,
            save_flow,
            load_flow,
            pick_open_flow_file,
            pick_save_flow_file,
            get_recent_logs,
            start_serial_monitor,
            stop_serial_monitor,
            send_serial_data,
            get_serial_monitor_status,
            check_system_health,
            save_flow_snapshot,
            list_flow_snapshots,
            load_flow_snapshot,
            delete_flow_snapshot,
            restore_flow_snapshot,
            explain_hardware_constraint,
            generate_flow_from_prompt,
            get_audit_events,
            verify_audit_log,
            export_audit_log,
            record_audit_event,
        ])
        .build(tauri::generate_context!())
        .expect("error building Embedded Flow Studio");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit = event {
            if let Some(mgr) = app_handle.try_state::<SerialMonitorManager>() {
                mgr.stop();
            }
            broadcast_log("INFO", "SYSTEM", "Embedded Flow Studio shutdown clean: resources released.");
        }
    });
}
