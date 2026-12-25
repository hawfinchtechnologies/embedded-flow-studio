use crate::targets::{get_shared_capabilities, CapabilityDefinition, TargetDefinition, TargetRegistry};
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub async fn list_targets(registry: State<'_, Arc<TargetRegistry>>) -> Result<Vec<TargetDefinition>, String> {
    Ok(registry.list())
}

#[tauri::command]
pub async fn list_capabilities() -> Result<Vec<CapabilityDefinition>, String> {
    Ok(get_shared_capabilities())
}
