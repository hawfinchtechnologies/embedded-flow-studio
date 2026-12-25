use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerialConfig {
    pub default_baud_rate: u32,
    pub read_timeout_ms: u64,
    pub dtr_rts_reset: bool,
    pub auto_connect: bool,
}

impl Default for SerialConfig {
    fn default() -> Self {
        Self {
            default_baud_rate: 115200,
            read_timeout_ms: 1000,
            dtr_rts_reset: true,
            auto_connect: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TargetConfig {
    pub default_mcu_family: String,
    pub default_flash_mode: String,
    pub default_flash_freq: String,
}

impl Default for TargetConfig {
    fn default() -> Self {
        Self {
            default_mcu_family: "esp32".to_string(),
            default_flash_mode: "dio".to_string(),
            default_flash_freq: "40m".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MqttConfig {
    pub default_broker: String,
    pub default_port: u16,
    pub client_id_prefix: String,
    pub keep_alive_seconds: u16,
}

impl Default for MqttConfig {
    fn default() -> Self {
        Self {
            default_broker: "broker.hivemq.com".to_string(),
            default_port: 1883,
            client_id_prefix: "flow-studio".to_string(),
            keep_alive_seconds: 60,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemConfig {
    pub log_level: String,
    pub log_retention_days: u32,
    pub enable_telemetry_stream: bool,
    pub theme: String,
}

impl Default for SystemConfig {
    fn default() -> Self {
        Self {
            log_level: "info".to_string(),
            log_retention_days: 14,
            enable_telemetry_stream: true,
            theme: "dark".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub serial: SerialConfig,
    pub target: TargetConfig,
    pub mqtt: MqttConfig,
    pub system: SystemConfig,
}
