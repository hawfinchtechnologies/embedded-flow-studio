use crate::core::flow_storage::FlowStorage;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use std::fs;
use std::io::{BufRead, Write};
use std::path::{Path, PathBuf};

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditEvent {
    pub id: String,
    pub timestamp: String,
    pub action: String,
    pub actor: String,
    pub details: serde_json::Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub signature: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditVerificationReport {
    pub is_valid: bool,
    pub total_events: usize,
    pub tampered_count: usize,
    pub verified_at: String,
    pub diagnostics: Vec<String>,
}

pub fn compute_signature(event: &AuditEvent, key: &[u8; 32]) -> String {
    let payload = format!(
        "{}|{}|{}|{}|{}",
        event.id,
        event.timestamp,
        event.action,
        event.actor,
        serde_json::to_string(&event.details).unwrap_or_default()
    );
    let mut mac = HmacSha256::new_from_slice(key).expect("HMAC supports 32-byte key");
    mac.update(payload.as_bytes());
    let bytes = mac.finalize().into_bytes();
    let mut hex_str = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write;
        let _ = write!(&mut hex_str, "{:02x}", b);
    }
    hex_str
}

pub fn verify_signature(event: &AuditEvent, key: &[u8; 32]) -> bool {
    let sig_hex = match &event.signature {
        Some(s) if s.len() == 64 => s,
        _ => return false,
    };
    let payload = format!(
        "{}|{}|{}|{}|{}",
        event.id,
        event.timestamp,
        event.action,
        event.actor,
        serde_json::to_string(&event.details).unwrap_or_default()
    );
    let mut mac = HmacSha256::new_from_slice(key).expect("HMAC supports 32-byte key");
    mac.update(payload.as_bytes());

    let mut sig_bytes = [0u8; 32];
    for (i, chunk) in sig_hex.as_bytes().as_chunks::<2>().0.iter().enumerate() {
        let Ok(byte_str) = std::str::from_utf8(chunk) else { return false };
        let Ok(byte_val) = u8::from_str_radix(byte_str, 16) else { return false };
        sig_bytes[i] = byte_val;
    }
    mac.verify_slice(&sig_bytes).is_ok()
}

/// Verifies every non-empty line in a JSONL audit journal, flagging malformed JSON as tampered.
pub fn verify_journal_lines(content: &str, key: &[u8; 32]) -> AuditVerificationReport {
    let mut total = 0usize;
    let mut tampered = 0usize;
    let mut diags = Vec::new();

    for (idx, raw_line) in content.lines().enumerate() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        total += 1;
        match serde_json::from_str::<AuditEvent>(line) {
            Ok(event) => {
                if !verify_signature(&event, key) {
                    tampered += 1;
                    diags.push(format!(
                        "Tampered or unsigned audit event detected at line {}: ID '{}' at {}",
                        idx + 1,
                        event.id,
                        event.timestamp
                    ));
                }
            }
            Err(_) => {
                tampered += 1;
                diags.push(format!(
                    "Corrupted or unparseable audit journal entry at line {}",
                    idx + 1
                ));
            }
        }
    }

    AuditVerificationReport {
        is_valid: tampered == 0,
        total_events: total,
        tampered_count: tampered,
        verified_at: chrono::Utc::now().to_rfc3339(),
        diagnostics: diags,
    }
}

pub struct AuditLogger;

impl AuditLogger {
    pub fn journal_path() -> PathBuf {
        dirs::config_dir()
            .map(|p| p.join("embedded-studio"))
            .unwrap_or_else(|| PathBuf::from("./config/embedded-studio"))
            .join("audit_journal.jsonl")
    }

    pub fn append_event(action: &str, actor: &str, details: serde_json::Value) -> Result<AuditEvent, String> {
        let key = FlowStorage::get_platform_key();
        let mut event = AuditEvent {
            id: uuid::Uuid::new_v4().to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            action: action.to_string(),
            actor: actor.to_string(),
            details,
            signature: None,
        };
        let sig = compute_signature(&event, &key);
        event.signature = Some(sig);

        let path = Self::journal_path();
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let line = serde_json::to_string(&event).map_err(|e| e.to_string())? + "\n";
        #[cfg(unix)]
        let mut file = {
            use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
            let file = fs::OpenOptions::new()
                .create(true)
                .append(true)
                .mode(0o600)
                .open(&path)
                .map_err(|e| e.to_string())?;
            let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
            file
        };
        #[cfg(not(unix))]
        let mut file = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&path)
            .map_err(|e| e.to_string())?;
        file.write_all(line.as_bytes()).map_err(|e| e.to_string())?;
        Ok(event)
    }

    pub fn read_all_events() -> Result<Vec<AuditEvent>, String> {
        let path = Self::journal_path();
        if !path.exists() {
            return Ok(Vec::new());
        }
        let file = fs::File::open(&path).map_err(|e| e.to_string())?;
        let reader = std::io::BufReader::new(file);
        let mut events = Vec::new();
        for line in reader.lines() {
            let line = line.map_err(|e| e.to_string())?;
            if line.trim().is_empty() {
                continue;
            }
            if let Ok(event) = serde_json::from_str::<AuditEvent>(&line) {
                events.push(event);
            }
        }
        Ok(events)
    }

    pub fn verify_journal() -> Result<AuditVerificationReport, String> {
        let path = Self::journal_path();
        let key = FlowStorage::get_platform_key();
        if !path.exists() {
            return Ok(verify_journal_lines("", &key));
        }
        let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        Ok(verify_journal_lines(&content, &key))
    }

    pub fn export_journal(dest: &Path) -> Result<usize, String> {
        let path = Self::journal_path();
        if !path.exists() {
            fs::write(dest, b"").map_err(|e| e.to_string())?;
            return Ok(0);
        }
        let events = Self::read_all_events()?;
        let count = events.len();
        fs::copy(&path, dest).map_err(|e| e.to_string())?;
        Ok(count)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_audit_journal_hmac_signing_and_tamper_detection() {
        let key = [42u8; 32];
        let mut event = AuditEvent {
            id: "evt-001".into(),
            timestamp: "2026-09-27T00:00:00Z".into(),
            action: "flash".into(),
            actor: "technician-1".into(),
            details: serde_json::json!({ "target": "esp32", "port": "/dev/ttyUSB0" }),
            signature: None,
        };

        let sig = compute_signature(&event, &key);
        event.signature = Some(sig.clone());
        assert!(verify_signature(&event, &key), "Valid signature should verify");

        // Tamper with details payload
        let mut tampered_event = event.clone();
        tampered_event.details = serde_json::json!({ "target": "esp32", "port": "/dev/ttyUSB1" });
        assert!(!verify_signature(&tampered_event, &key), "Tampered details must fail verification");

        // Tamper with signature
        let mut bad_sig_event = event.clone();
        bad_sig_event.signature = Some("0".repeat(64));
        assert!(!verify_signature(&bad_sig_event, &key), "Invalid signature must fail verification");
    }

    #[test]
    fn test_verify_journal_lines_detects_corrupted_jsonl() {
        let key = [7u8; 32];
        let mut valid_event = AuditEvent {
            id: "evt-valid".into(),
            timestamp: "2026-12-10T00:00:00Z".into(),
            action: "save".into(),
            actor: "operator".into(),
            details: serde_json::json!({ "ok": true }),
            signature: None,
        };
        valid_event.signature = Some(compute_signature(&valid_event, &key));
        let valid_line = serde_json::to_string(&valid_event).unwrap();

        let clean_report = verify_journal_lines(&format!("{valid_line}\n\n"), &key);
        assert!(clean_report.is_valid);
        assert_eq!(clean_report.total_events, 1);
        assert_eq!(clean_report.tampered_count, 0);

        let corrupted_content = format!("{valid_line}\n{{corrupted-not-json\n");
        let report = verify_journal_lines(&corrupted_content, &key);
        assert!(!report.is_valid, "Corrupted JSONL line must fail verification");
        assert_eq!(report.total_events, 2);
        assert_eq!(report.tampered_count, 1);
        assert!(report.diagnostics.iter().any(|d| d.contains("line 2")));
    }
}
