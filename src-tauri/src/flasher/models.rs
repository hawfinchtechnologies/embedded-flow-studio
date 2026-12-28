use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SketchFile {
    pub path: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlashProgress {
    pub percentage: u8,
    pub step: String,
    pub detail: String,
    pub is_complete: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlashRequest {
    pub port_path: String,
    pub target_id: String,
    pub baud_rate: u32,
    pub erase_all: bool,
    pub source_code: Option<String>,
    #[serde(default)]
    pub files: Option<Vec<SketchFile>>,
}
