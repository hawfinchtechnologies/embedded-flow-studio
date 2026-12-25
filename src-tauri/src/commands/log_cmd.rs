use crate::logging::{read_recent_logs, LogEntry};

#[tauri::command]
pub async fn get_recent_logs(max_lines: Option<usize>) -> Result<Vec<LogEntry>, String> {
    let limit = max_lines.unwrap_or(200);
    Ok(read_recent_logs(limit))
}
