use crate::core::{DeviceScanner, DiscoveredDevice};
use crate::logging::broadcast_log;

#[tauri::command]
pub async fn scan_devices() -> Result<Vec<DiscoveredDevice>, String> {
    broadcast_log("DEBUG", "COMMAND", "Scanning for connected hardware devices");
    let devices = DeviceScanner::scan_ports();
    Ok(devices)
}
