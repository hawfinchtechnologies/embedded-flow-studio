use crate::core::SerialMonitorManager;
use tauri::{AppHandle, Runtime, State};

#[tauri::command]
pub async fn start_serial_monitor<R: Runtime>(
    app: AppHandle<R>,
    port_path: String,
    baud_rate: u32,
    mgr: State<'_, SerialMonitorManager>,
) -> Result<(), String> {
    mgr.start(app, port_path, baud_rate)
}

#[tauri::command]
pub async fn stop_serial_monitor(
    mgr: State<'_, SerialMonitorManager>,
) -> Result<(), String> {
    mgr.stop();
    Ok(())
}

#[tauri::command]
pub async fn send_serial_data(
    data: String,
    mgr: State<'_, SerialMonitorManager>,
) -> Result<(), String> {
    mgr.send(data.into_bytes())
}

#[tauri::command]
pub async fn get_serial_monitor_status(
    mgr: State<'_, SerialMonitorManager>,
) -> Result<bool, String> {
    Ok(mgr.is_connected())
}
