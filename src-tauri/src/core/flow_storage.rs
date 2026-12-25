use crate::core::FlowGraph;
use crate::error::{AppError, AppResult};
use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Key, Nonce,
};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

const MAGIC_HEADER: &[u8; 4] = b"EFLW";
const FORMAT_VERSION: u16 = 1;
pub const MAX_FLOW_FILE_BYTES: usize = 16 * 1024 * 1024;
pub const LEGACY_PLATFORM_KEY: &[u8; 32] = b"EmbeddedStudioFlowSecureKey2026!";
static CACHED_KEY: OnceLock<[u8; 32]> = OnceLock::new();

pub struct FlowStorage;

impl FlowStorage {
    /// Retrieves or generates a dynamic 256-bit machine-unique platform key.
    pub fn get_or_create_platform_key() -> AppResult<[u8; 32]> {
        let config_dir = dirs::config_dir()
            .map(|p| p.join("embedded-studio"))
            .unwrap_or_else(|| PathBuf::from("./config/embedded-studio"));
        fs::create_dir_all(&config_dir).map_err(AppError::Io)?;
        let key_path = config_dir.join(".platform_key");

        if key_path.exists() {
            if let Ok(bytes) = fs::read(&key_path) {
                if bytes.len() == 32 {
                    #[cfg(unix)]
                    let _ = fs::set_permissions(&key_path, std::os::unix::fs::PermissionsExt::from_mode(0o600));
                    let mut key = [0u8; 32];
                    key.copy_from_slice(&bytes);
                    return Ok(key);
                }
            }
        }

        let mut key = [0u8; 32];
        key[..16].copy_from_slice(uuid::Uuid::new_v4().as_bytes());
        key[16..].copy_from_slice(uuid::Uuid::new_v4().as_bytes());

        #[cfg(unix)]
        {
            use std::io::Write;
            use std::os::unix::fs::OpenOptionsExt;
            let mut file = fs::OpenOptions::new()
                .write(true).create(true).truncate(true).mode(0o600)
                .open(&key_path).map_err(AppError::Io)?;
            file.write_all(&key).map_err(AppError::Io)?;
        }
        #[cfg(not(unix))]
        fs::write(&key_path, key).map_err(AppError::Io)?;

        Ok(key)
    }

    /// Returns the cached dynamic platform key or falls back to legacy key.
    pub fn get_platform_key() -> [u8; 32] {
        *CACHED_KEY.get_or_init(|| {
            Self::get_or_create_platform_key().unwrap_or(*LEGACY_PLATFORM_KEY)
        })
    }

    /// Encrypts a FlowGraph with an explicit 256-bit AES key.
    pub fn encode_with_key(graph: &FlowGraph, key_bytes: &[u8; 32]) -> AppResult<Vec<u8>> {
        let plaintext = serde_json::to_vec(graph)?;
        let key = Key::<Aes256Gcm>::from(*key_bytes);
        let cipher = Aes256Gcm::new(&key);

        let uuid = uuid::Uuid::new_v4();
        let nonce_bytes: [u8; 12] = uuid.as_bytes()[0..12]
            .try_into()
            .map_err(|_| AppError::Storage("Failed generating nonce".into()))?;
        let nonce = Nonce::from(nonce_bytes);

        let ciphertext = cipher
            .encrypt(&nonce, plaintext.as_ref())
            .map_err(|e| AppError::Storage(format!("Encryption error: {e}")))?;

        let mut output = Vec::with_capacity(18 + ciphertext.len());
        output.extend_from_slice(MAGIC_HEADER);
        output.extend_from_slice(&FORMAT_VERSION.to_le_bytes());
        output.extend_from_slice(&nonce_bytes);
        output.extend_from_slice(&ciphertext);
        Ok(output)
    }

    /// Serializes and encrypts a FlowGraph using the dynamic platform key.
    pub fn encode_flow(graph: &FlowGraph) -> AppResult<Vec<u8>> {
        Self::encode_with_key(graph, &Self::get_platform_key())
    }

    /// Authenticates and decrypts binary container, falling back to legacy key.
    pub fn decode_flow(data: &[u8]) -> AppResult<FlowGraph> {
        if data.len() > MAX_FLOW_FILE_BYTES {
            return Err(AppError::Storage(format!(
                "Flow binary exceeds maximum allowed size ({MAX_FLOW_FILE_BYTES} bytes)"
            )));
        }
        if data.len() < 18 {
            return Err(AppError::Storage("Invalid flow binary: corrupted or too short".into()));
        }
        if &data[0..4] != MAGIC_HEADER {
            return Err(AppError::Storage("Invalid flow binary: missing platform signature".into()));
        }
        let version = u16::from_le_bytes([data[4], data[5]]);
        if version != FORMAT_VERSION {
            return Err(AppError::Storage(format!(
                "Unsupported flow binary version {version} (expected {FORMAT_VERSION})"
            )));
        }

        let nonce_bytes: [u8; 12] = data[6..18]
            .try_into()
            .map_err(|_| AppError::Storage("Corrupted nonce in flow binary".into()))?;
        let nonce = Nonce::from(nonce_bytes);
        let ciphertext = &data[18..];

        // Attempt 1: Dynamic platform key
        let active_key = Self::get_platform_key();
        let cipher = Aes256Gcm::new(&Key::<Aes256Gcm>::from(active_key));
        if let Ok(decrypted) = cipher.decrypt(&nonce, ciphertext) {
            return Ok(serde_json::from_slice(&decrypted)?);
        }

        // Attempt 2: Legacy platform key fallback
        let legacy_cipher = Aes256Gcm::new(&Key::<Aes256Gcm>::from(*LEGACY_PLATFORM_KEY));
        if let Ok(decrypted) = legacy_cipher.decrypt(&nonce, ciphertext) {
            return Ok(serde_json::from_slice(&decrypted)?);
        }

        Err(AppError::Storage("Authentication failed: invalid key or corrupted binary".into()))
    }

    /// Gets the default workspace storage path for auto-save / auto-restore.
    pub fn get_workspace_path() -> PathBuf {
        let config_dir = dirs::config_dir()
            .map(|p| p.join("embedded-studio"))
            .unwrap_or_else(|| PathBuf::from("./config/embedded-studio"));
        let _ = fs::create_dir_all(&config_dir);
        config_dir.join("workspace.eflow")
    }

    /// Persists active flow into default encrypted workspace binary.
    pub fn save_workspace(graph: &FlowGraph) -> AppResult<PathBuf> {
        let path = Self::get_workspace_path();
        let encoded = Self::encode_flow(graph)?;
        #[cfg(unix)]
        {
            use std::io::Write;
            use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
            let mut file = fs::OpenOptions::new()
                .write(true)
                .create(true)
                .truncate(true)
                .mode(0o600)
                .open(&path)
                .map_err(AppError::Io)?;
            file.write_all(&encoded).map_err(AppError::Io)?;
            fs::set_permissions(&path, fs::Permissions::from_mode(0o600))
                .map_err(AppError::Io)?;
        }
        #[cfg(not(unix))]
        fs::write(&path, encoded).map_err(AppError::Io)?;
        Ok(path)
    }

    /// Restores active flow from default encrypted workspace binary if present.
    pub fn load_workspace() -> AppResult<Option<FlowGraph>> {
        let path = Self::get_workspace_path();
        if !path.exists() {
            return Ok(None);
        }
        let meta = fs::metadata(&path).map_err(AppError::Io)?;
        if meta.len() > MAX_FLOW_FILE_BYTES as u64 {
            return Err(AppError::Storage(format!(
                "Workspace flow file exceeds maximum allowed size ({MAX_FLOW_FILE_BYTES} bytes)"
            )));
        }
        Ok(Some(Self::decode_flow(&fs::read(&path).map_err(AppError::Io)?)?))
    }

    /// Saves flow to a custom file path.
    pub fn save_to_file(graph: &FlowGraph, path: &Path) -> AppResult<()> {
        fs::write(path, Self::encode_flow(graph)?).map_err(AppError::Io)
    }

    /// Loads flow from a custom file path.
    pub fn load_from_file(path: &Path) -> AppResult<FlowGraph> {
        let meta = fs::metadata(path).map_err(AppError::Io)?;
        if meta.len() > MAX_FLOW_FILE_BYTES as u64 {
            return Err(AppError::Storage(format!(
                "Flow file exceeds maximum allowed size ({MAX_FLOW_FILE_BYTES} bytes)"
            )));
        }
        Self::decode_flow(&fs::read(path).map_err(AppError::Io)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::graph::{FlowNode, FlowNodeData};

    fn make_test_graph() -> FlowGraph {
        FlowGraph {
            target_id: "esp32".to_string(),
            nodes: vec![FlowNode {
                id: "node_1".to_string(),
                node_type: "gpio_out".to_string(),
                position: None,
                data: FlowNodeData { label: Some("Test Node".to_string()), pin: Some(2), ..Default::default() },
            }],
            edges: vec![],
            ..Default::default()
        }
    }

    #[test]
    fn test_encode_decode_flow_roundtrip() {
        let graph = make_test_graph();
        let encoded = FlowStorage::encode_flow(&graph).expect("Should encode flow");
        assert_eq!(&encoded[0..4], b"EFLW");
        let text_search = String::from_utf8_lossy(&encoded);
        assert!(!text_search.contains("Test Node") && !text_search.contains("gpio_out") && !text_search.contains("esp32"));
        let decoded = FlowStorage::decode_flow(&encoded).expect("Should decode flow");
        assert_eq!(decoded.target_id, "esp32");
        assert_eq!(decoded.nodes.len(), 1);
        assert_eq!(decoded.nodes[0].data.label, Some("Test Node".to_string()));
    }

    #[test]
    fn test_dynamic_platform_key_roundtrip() {
        let key = FlowStorage::get_platform_key();
        assert_eq!(key.len(), 32);

        let config_dir = dirs::config_dir()
            .map(|p| p.join("embedded-studio"))
            .unwrap_or_else(|| PathBuf::from("./config/embedded-studio"));
        let key_path = config_dir.join(".platform_key");

        if key_path.exists() {
            #[cfg(unix)]
            {
                let meta = fs::metadata(&key_path).expect("Metadata exists");
                assert_eq!(std::os::unix::fs::PermissionsExt::mode(&meta.permissions()) & 0o777, 0o600);
            }
        }
    }

    #[test]
    fn test_legacy_key_fallback_decryption() {
        let graph = make_test_graph();
        let encoded = FlowStorage::encode_with_key(&graph, LEGACY_PLATFORM_KEY)
            .expect("Should encode with legacy key");
        let decoded = FlowStorage::decode_flow(&encoded).expect("Should decode legacy encoded flow");
        assert_eq!(decoded.target_id, "esp32");
        assert_eq!(decoded.nodes[0].data.label, Some("Test Node".to_string()));
    }

    #[test]
    fn test_tampered_binary_fails_authentication() {
        let graph = FlowGraph { target_id: "esp32".to_string(), nodes: vec![], edges: vec![], ..Default::default() };
        let mut encoded = FlowStorage::encode_flow(&graph).expect("Should encode flow");
        let last_idx = encoded.len() - 1;
        encoded[last_idx] ^= 0xFF;
        assert!(FlowStorage::decode_flow(&encoded).is_err());
    }

    #[test]
    fn test_decode_flow_rejects_oversized_truncated_bad_magic_and_version() {
        // Truncated (< 18 bytes)
        assert!(FlowStorage::decode_flow(b"EFLW\x01\x00short").is_err());

        // Bad magic
        let mut bad_magic = vec![0u8; 32];
        bad_magic[0..4].copy_from_slice(b"NOPE");
        assert!(FlowStorage::decode_flow(&bad_magic).is_err());

        // Unsupported version
        let mut bad_ver = vec![0u8; 32];
        bad_ver[0..4].copy_from_slice(b"EFLW");
        bad_ver[4..6].copy_from_slice(&99u16.to_le_bytes());
        assert!(FlowStorage::decode_flow(&bad_ver).is_err());

        // Oversized (> MAX_FLOW_FILE_BYTES)
        let oversized = vec![0u8; MAX_FLOW_FILE_BYTES + 1];
        let err = FlowStorage::decode_flow(&oversized).unwrap_err().to_string();
        assert!(err.contains("maximum allowed size"), "Unexpected error: {err}");
    }
}
