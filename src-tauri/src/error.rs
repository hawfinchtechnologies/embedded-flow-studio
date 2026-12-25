use serde::Serialize;
use thiserror::Error;

/// Structured enterprise error representation sent to the frontend.
#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ErrorPayload {
    pub code: String,
    pub message: String,
    pub remedy: Option<String>,
    pub details: Option<String>,
}

#[derive(Error, Debug)]
pub enum AppError {
    #[error("Configuration error: {0}")]
    Config(String),

    #[error("Serial hardware error on port '{port}': {reason}")]
    Serial {
        port: String,
        reason: String,
    },

    #[error("Device detection error: {0}")]
    DeviceScan(String),

    #[error("Validation failed: {0}")]
    Validation(String),

    #[error("Target hardware error: {0}")]
    Target(String),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),

    #[error("Storage error: {0}")]
    Storage(String),
}

impl AppError {
    pub fn to_payload(&self) -> ErrorPayload {
        match self {
            AppError::Config(msg) => ErrorPayload {
                code: "CONFIG_ERROR".into(),
                message: msg.clone(),
                remedy: Some("Check settings file syntax or reset to defaults.".into()),
                details: None,
            },
            AppError::Serial { port, reason } => ErrorPayload {
                code: "SERIAL_ERROR".into(),
                message: format!("Failed communicating with {port}: {reason}"),
                remedy: Some("Verify USB connection, permissions (dialout group), or close other serial monitors.".into()),
                details: Some(format!("Port: {port}")),
            },
            AppError::DeviceScan(msg) => ErrorPayload {
                code: "DEVICE_SCAN_FAILED".into(),
                message: msg.clone(),
                remedy: Some("Ensure your user has access to /dev/tty* or /sys/class/tty.".into()),
                details: None,
            },
            AppError::Validation(msg) => ErrorPayload {
                code: "GRAPH_VALIDATION_FAILED".into(),
                message: msg.clone(),
                remedy: Some("Review pin assignments in the node inspector against the target MCU pinout.".into()),
                details: None,
            },
            AppError::Target(msg) => ErrorPayload {
                code: "TARGET_NOT_SUPPORTED".into(),
                message: msg.clone(),
                remedy: Some("Select an officially supported target profile from the hardware registry.".into()),
                details: None,
            },
            AppError::Io(e) => ErrorPayload {
                code: "IO_ERROR".into(),
                message: e.to_string(),
                remedy: Some("Check disk permissions and storage availability.".into()),
                details: None,
            },
            AppError::Serialization(e) => ErrorPayload {
                code: "SERIALIZATION_ERROR".into(),
                message: e.to_string(),
                remedy: Some("Verify JSON schema compatibility.".into()),
                details: None,
            },
            AppError::Storage(msg) => ErrorPayload {
                code: "STORAGE_ERROR".into(),
                message: msg.clone(),
                remedy: Some("Flow binary may be corrupted or created with an incompatible platform version.".into()),
                details: None,
            },
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        self.to_payload().serialize(serializer)
    }
}

pub type AppResult<T> = Result<T, AppError>;
