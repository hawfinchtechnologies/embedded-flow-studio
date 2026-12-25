use crate::core::audit::{AuditEvent, AuditLogger, AuditVerificationReport};
use std::fs;
use std::path::{Component, PathBuf};

const ALLOWED_EXPORT_EXTENSIONS: &[&str] = &["jsonl", "json", "log", "txt", "eflow"];

/// Validates an audit export destination path against traversal, unsafe extensions, and symlinks.
pub fn validate_audit_export_path(path_str: &str) -> Result<PathBuf, String> {
    let trimmed = path_str.trim();
    if trimmed.is_empty() {
        return Err("Destination path cannot be empty".to_string());
    }
    if trimmed.contains('\0') {
        return Err("Destination path cannot contain NUL bytes".to_string());
    }

    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err("Audit export path must be an absolute path".to_string());
    }
    for component in path.components() {
        if matches!(component, Component::ParentDir) {
            return Err("Directory traversal ('..') is not permitted".to_string());
        }
    }

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase);
    if !ext
        .as_deref()
        .is_some_and(|e| ALLOWED_EXPORT_EXTENSIONS.contains(&e))
    {
        return Err(
            "Audit export file must use an allowed extension (.jsonl, .json, .log, .txt, .eflow)"
                .to_string(),
        );
    }

    let parent = path
        .parent()
        .ok_or_else(|| "Audit export path must have a parent directory".to_string())?;
    if !parent.exists() || !parent.is_dir() {
        return Err(format!("Parent directory does not exist: {}", parent.display()));
    }

    if let Ok(meta) = fs::symlink_metadata(&path) {
        if meta.file_type().is_symlink() {
            return Err("Audit export destination cannot be a symbolic link".to_string());
        }
        if meta.is_dir() {
            return Err("Audit export destination cannot be an existing directory".to_string());
        }
    }

    Ok(path)
}

#[tauri::command]
pub async fn get_audit_events() -> Result<Vec<AuditEvent>, String> {
    AuditLogger::read_all_events()
}

#[tauri::command]
pub async fn verify_audit_log() -> Result<AuditVerificationReport, String> {
    AuditLogger::verify_journal()
}

#[tauri::command]
pub async fn export_audit_log(destination_path: String) -> Result<usize, String> {
    let dest = validate_audit_export_path(&destination_path)?;
    AuditLogger::export_journal(&dest)
}

#[tauri::command]
pub async fn record_audit_event(
    action: String,
    actor: String,
    details: serde_json::Value,
) -> Result<AuditEvent, String> {
    AuditLogger::append_event(&action, &actor, details)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_temp_dir(prefix: &str) -> tempfile::TempDir {
        tempfile::Builder::new()
            .prefix(&format!("{prefix}_"))
            .tempdir()
            .expect("create temp test dir")
    }

    #[test]
    fn test_validate_audit_export_path_accepts_allowed_extensions() {
        let dir = make_temp_dir("audit_export_valid");
        for ext in ["jsonl", "json", "log", "txt", "eflow", "JSONL"] {
            let p = dir.path().join(format!("audit.{ext}"));
            let res = validate_audit_export_path(p.to_str().unwrap());
            assert!(res.is_ok(), "Expected .{ext} to be allowed, got: {res:?}");
        }
    }

    #[test]
    fn test_validate_audit_export_path_rejects_empty_and_nul() {
        assert!(validate_audit_export_path("").is_err());
        assert!(validate_audit_export_path("   ").is_err());
        let dir = make_temp_dir("audit_export_nul");
        let nul_path = format!("{}/audit\0.jsonl", dir.path().display());
        assert!(validate_audit_export_path(&nul_path).is_err());
    }

    #[test]
    fn test_validate_audit_export_path_rejects_relative_and_traversal() {
        assert!(validate_audit_export_path("audit.jsonl").is_err());
        assert!(validate_audit_export_path("./nested/audit.jsonl").is_err());
        let dir = make_temp_dir("audit_export_trav");
        let trav = format!("{}/../escaped.jsonl", dir.path().display());
        assert!(validate_audit_export_path(&trav).is_err());
    }

    #[test]
    fn test_validate_audit_export_path_rejects_disallowed_extensions() {
        let dir = make_temp_dir("audit_export_ext");
        for name in ["audit.sh", "audit.exe", "audit.bat", "audit_no_ext"] {
            let p = dir.path().join(name);
            assert!(
                validate_audit_export_path(p.to_str().unwrap()).is_err(),
                "Expected {name} to be rejected"
            );
        }
    }

    #[test]
    fn test_validate_audit_export_path_rejects_missing_parent_and_existing_dir() {
        let missing = if cfg!(windows) {
            "C:\\nonexistent_audit_dir_99999\\audit.jsonl"
        } else {
            "/nonexistent_audit_dir_99999/audit.jsonl"
        };
        assert!(validate_audit_export_path(missing).is_err());

        let dir = make_temp_dir("audit_export_dir");
        let existing_dir = dir.path().join("subdir.jsonl");
        fs::create_dir_all(&existing_dir).unwrap();
        assert!(validate_audit_export_path(existing_dir.to_str().unwrap()).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn test_validate_audit_export_path_rejects_symlink() {
        use std::os::unix::fs::symlink;
        let dir = make_temp_dir("audit_export_sym");
        let target = dir.path().join("real.jsonl");
        fs::write(&target, b"").unwrap();
        let link = dir.path().join("link.jsonl");
        symlink(&target, &link).unwrap();

        let err = validate_audit_export_path(link.to_str().unwrap()).unwrap_err();
        assert!(err.contains("symbolic link"), "Unexpected error: {err}");
    }
}
