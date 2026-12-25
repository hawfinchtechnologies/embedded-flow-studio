use crate::config::{AppConfig, ConfigManager};
use crate::logging::broadcast_log;
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub async fn get_config(config_mgr: State<'_, Arc<ConfigManager>>) -> Result<AppConfig, String> {
    Ok(config_mgr.get())
}

#[tauri::command]
pub async fn update_config(
    new_config: AppConfig, // Tauri maps frontend camelCase `newConfig` to `new_config`
    config_mgr: State<'_, Arc<ConfigManager>>,
) -> Result<(), String> {
    broadcast_log("INFO", "CONFIG", "Application configuration updated by user");
    config_mgr.update(new_config).map_err(|e| e.to_string())
}
