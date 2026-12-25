use crate::core::graph::FlowGraph;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotSummary {
    pub id: String,
    pub timestamp: i64,
    pub label: String,
    pub node_count: usize,
    pub edge_count: usize,
    pub target_id: String,
}

pub(crate) fn get_history_dir() -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("embedded-studio")
        .join("history")
}

pub fn sanitize_id(id: &str) -> Result<&str, String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Invalid snapshot ID: contains illegal characters or path traversal".to_string());
    }
    Ok(id)
}

fn load_manifest(dir: &Path) -> Vec<SnapshotSummary> {
    let manifest_path = dir.join("manifest.json");
    if let Ok(content) = fs::read_to_string(&manifest_path) {
        serde_json::from_str(&content).unwrap_or_default()
    } else {
        Vec::new()
    }
}

fn save_manifest(dir: &Path, summaries: &[SnapshotSummary]) -> Result<(), String> {
    let manifest_path = dir.join("manifest.json");
    let json = serde_json::to_string_pretty(summaries).map_err(|e| e.to_string())?;
    fs::write(&manifest_path, json).map_err(|e| e.to_string())
}

pub fn save_snapshot_internal(graph: &FlowGraph, label: Option<String>) -> Result<SnapshotSummary, String> {
    let dir = get_history_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let id = Uuid::new_v4().to_string();
    let timestamp = Utc::now().timestamp_millis();
    let label = label.unwrap_or_else(|| format!("Snapshot {}", Utc::now().format("%Y-%m-%d %H:%M:%S")));

    let summary = SnapshotSummary {
        id: id.clone(),
        timestamp,
        label,
        node_count: graph.nodes.len(),
        edge_count: graph.edges.len(),
        target_id: graph.target_id.clone(),
    };

    let snapshot_path = dir.join(format!("snapshot_{}.json", id));
    let graph_json = serde_json::to_string_pretty(graph).map_err(|e| e.to_string())?;
    fs::write(&snapshot_path, graph_json).map_err(|e| e.to_string())?;

    let mut manifest = load_manifest(&dir);
    manifest.insert(0, summary.clone());
    if manifest.len() > 100 {
        manifest.truncate(100);
    }
    save_manifest(&dir, &manifest)?;

    Ok(summary)
}

#[tauri::command]
pub async fn save_flow_snapshot(
    graph: FlowGraph,
    label: Option<String>,
) -> Result<SnapshotSummary, String> {
    save_snapshot_internal(&graph, label)
}

#[tauri::command]
pub async fn list_flow_snapshots() -> Result<Vec<SnapshotSummary>, String> {
    let dir = get_history_dir();
    Ok(load_manifest(&dir))
}

#[tauri::command]
pub async fn load_flow_snapshot(id: String) -> Result<FlowGraph, String> {
    let safe_id = sanitize_id(&id)?;
    let dir = get_history_dir();
    let path = dir.join(format!("snapshot_{}.json", safe_id));
    if !path.is_file() {
        return Err(format!("Snapshot {} does not exist", safe_id));
    }
    let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&content).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_flow_snapshot(id: String) -> Result<(), String> {
    let safe_id = sanitize_id(&id)?;
    let dir = get_history_dir();
    let path = dir.join(format!("snapshot_{}.json", safe_id));
    if path.is_file() {
        let _ = fs::remove_file(&path);
    }
    let mut manifest = load_manifest(&dir);
    manifest.retain(|s| s.id != safe_id);
    save_manifest(&dir, &manifest)
}

#[tauri::command]
pub async fn restore_flow_snapshot(id: String) -> Result<FlowGraph, String> {
    let graph = load_flow_snapshot(id).await?;
    let _ = crate::core::FlowStorage::save_workspace(&graph);
    Ok(graph)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_id_valid() {
        assert!(sanitize_id("snap-123_abc").is_ok());
        assert!(sanitize_id("01234567-89ab-cdef-0123-456789abcdef").is_ok());
    }

    #[test]
    fn test_sanitize_id_rejections() {
        assert!(sanitize_id("../secret").is_err());
        assert!(sanitize_id("/etc/passwd").is_err());
        assert!(sanitize_id("snap;rm -rf").is_err());
        assert!(sanitize_id("").is_err());
    }

    #[test]
    fn test_snapshot_lifecycle_in_temp() {
        let temp_dir = tempfile::Builder::new()
            .prefix("test_hist_")
            .tempdir()
            .expect("create temp hist dir");

        let graph = FlowGraph {
            target_id: "esp32".to_string(),
            nodes: vec![],
            edges: vec![],
            ..Default::default()
        };

        let summary = SnapshotSummary {
            id: "test-snap-1".to_string(),
            timestamp: 1000,
            label: "Test".to_string(),
            node_count: 0,
            edge_count: 0,
            target_id: "esp32".to_string(),
        };

        save_manifest(temp_dir.path(), std::slice::from_ref(&summary)).unwrap();
        let loaded = load_manifest(temp_dir.path());
        assert_eq!(loaded.len(), 1);
        assert_eq!(loaded[0].id, "test-snap-1");

        let snap_file = temp_dir.path().join("snapshot_test-snap-1.json");
        fs::write(&snap_file, serde_json::to_string(&graph).unwrap()).unwrap();
        assert!(snap_file.is_file());
    }
}
