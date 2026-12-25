use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PinDefinition {
    pub number: u32,
    pub name: String,
    pub capabilities: Vec<String>,
    pub is_input_only: bool,
    pub is_strapping_pin: bool,
    pub warning: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TargetDefinition {
    pub id: String,
    pub name: String,
    pub family: String,
    pub vendor: String,
    pub architecture: String,
    pub default_baud_rate: u32,
    pub supported_flash_modes: Vec<String>,
    pub supported_flash_frequencies: Vec<String>,
    pub pins: Vec<PinDefinition>,
    pub supported_capabilities: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapabilityDefinition {
    pub id: String,
    pub name: String,
    pub category: String,
    pub description: String,
    pub requires_hardware: bool,
    pub icon: String,
}
