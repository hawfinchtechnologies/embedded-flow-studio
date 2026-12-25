use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowNodeData {
    pub label: Option<String>,
    pub pin: Option<u32>,
    pub pull: Option<String>,
    pub debounce_ms: Option<u64>,
    pub topic: Option<String>,
    pub qos: Option<u8>,
    pub broker: Option<String>,
    pub port: Option<u16>,
    pub mqtt_username: Option<String>,
    pub mqtt_password: Option<String>,
    pub client_id: Option<String>,
    pub keep_alive: Option<u16>,
    pub ssid: Option<String>,
    pub password: Option<String>,
    pub interval_ms: Option<u64>,
    pub include_temp: Option<bool>,
    pub include_heap: Option<bool>,
    pub include_uptime: Option<bool>,
    pub sleep_seconds: Option<u64>,
    pub wake_pin: Option<u32>,
    pub wake_level: Option<String>,
    pub sleep_mode: Option<String>,
    pub peer_mac: Option<String>,
    pub esp_now_role: Option<String>,
    pub channel: Option<u8>,
    pub web_port: Option<u16>,
    pub web_title: Option<String>,
    pub enable_rest_api: Option<bool>,
    pub code_snippet: Option<String>,
    pub return_type: Option<String>,
    pub frequency: Option<u32>,
    pub resolution: Option<u8>,
    pub initial_duty: Option<u32>,
    pub pwm_channel: Option<u8>,
    pub json_key: Option<String>,
    pub in_min: Option<f64>,
    pub in_max: Option<f64>,
    pub out_min: Option<f64>,
    pub out_max: Option<f64>,
    pub clamp: Option<bool>,
    pub operator: Option<String>,
    pub threshold: Option<f64>,
    // Milestone v0.2.0: Sensor & Timing Expansion
    pub adc_pin: Option<u32>,
    pub attenuation: Option<String>,
    pub voltage_ref: Option<f64>,
    pub samples_avg: Option<u32>,
    pub one_shot: Option<bool>,
    pub start_on_boot: Option<bool>,
    pub filter_type: Option<String>,
    pub window_size: Option<u32>,
    pub alpha: Option<f64>,
    pub template: Option<String>,
    pub input_count: Option<u32>,
    pub precision: Option<u32>,
    pub mode: Option<String>,
    pub min_interval_ms: Option<u64>,
    pub upper_threshold: Option<f64>,
    pub lower_threshold: Option<f64>,
    // Milestone v0.3.0: Protocol, Display & Logic Expansion
    pub sensor_type: Option<String>,
    pub i2c_sda: Option<u32>,
    pub i2c_scl: Option<u32>,
    pub i2c_addr: Option<u32>,
    pub output_key: Option<String>,
    pub poll_interval_ms: Option<u64>,
    pub display_title: Option<String>,
    pub display_lines: Option<u8>,
    pub flip_display: Option<bool>,
    pub show_progress_bar: Option<bool>,
    pub uart_port: Option<u8>,
    pub baud_rate: Option<u32>,
    pub rx_pin: Option<u32>,
    pub tx_pin: Option<u32>,
    pub uart_mode: Option<String>,
    pub delimiter: Option<String>,
    pub device_name: Option<String>,
    pub service_uuid: Option<String>,
    pub char_uuid: Option<String>,
    pub notify_on_change: Option<bool>,
    pub notify_interval_ms: Option<u64>,
    pub gate_type: Option<String>,
    pub initial_state: Option<bool>,
    pub auto_reset_ms: Option<u64>,
    pub invert_output: Option<bool>,
    pub max_count: Option<u32>,
    pub step_value: Option<u32>,
    pub reset_on_overflow: Option<bool>,
    pub output_on_every: Option<u32>,
    // Milestone v0.4.0: Industrial, Long-Range & Multi-Target
    pub slave_id: Option<u8>,
    pub register_addr: Option<u16>,
    pub register_count: Option<u16>,
    pub function_code: Option<u8>,
    pub de_pin: Option<u32>,
    pub frequency_mhz: Option<f64>,
    pub spreading_factor: Option<u8>,
    pub bandwidth_khz: Option<f64>,
    pub coding_rate: Option<u8>,
    pub tx_power_dbm: Option<i8>,
    pub spi_cs_pin: Option<u32>,
    pub reset_pin: Option<u32>,
    pub irq_pin: Option<u32>,
    pub ota_password: Option<String>,
    pub ota_port: Option<u16>,
    pub ota_mode: Option<String>,
    pub http_endpoint: Option<String>,
    pub ca_cert: Option<String>,
    pub client_cert: Option<String>,
    pub client_key: Option<String>,
    pub tls_port: Option<u16>,
    pub clean_session: Option<bool>,
    pub custom_props: Option<HashMap<String, serde_json::Value>>,
    // Milestone v0.5.0: Node Grouping & Subflows
    pub subflow_name: Option<String>,
    pub subflow_description: Option<String>,
    pub subflow_nodes: Option<Vec<FlowNode>>,
    pub subflow_edges: Option<Vec<FlowEdge>>,
    pub subflow_inputs: Option<Vec<SubflowSocket>>,
    pub subflow_outputs: Option<Vec<SubflowSocket>>,
    // Milestone v0.6.0: Enterprise, Simulation & Topology
    // SPI Device (SD Card)
    pub spi_clk_pin: Option<u32>,
    pub spi_mosi_pin: Option<u32>,
    pub spi_miso_pin: Option<u32>,
    pub sd_file_name: Option<String>,
    pub max_file_size_kb: Option<u32>,
    pub prepend_timestamp: Option<bool>,
    pub mount_point: Option<String>,
    // FreeRTOS Task Pinning
    pub core_id: Option<u8>,
    pub stack_size: Option<u32>,
    pub priority: Option<u8>,
    pub task_name: Option<String>,
    pub task_delay_ms: Option<u64>,
    // Modbus TCP Client / Server
    pub modbus_tcp_mode: Option<String>,
    pub server_ip: Option<String>,
    pub tcp_port: Option<u16>,
    pub unit_id: Option<u8>,
    pub modbus_function: Option<u8>,
    pub start_address: Option<u16>,
    pub reg_count: Option<u16>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubflowSocket {
    pub id: String,
    pub label: String,
    #[serde(rename = "type")]
    pub socket_type: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodePosition {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowNode {
    pub id: String,
    #[serde(rename = "type")]
    pub node_type: String,
    pub position: Option<NodePosition>,
    pub data: FlowNodeData,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowEdge {
    pub id: String,
    pub source: String,
    pub source_handle: Option<String>,
    pub target: String,
    pub target_handle: Option<String>,
    pub animated: Option<bool>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowGraph {
    pub target_id: String,
    pub nodes: Vec<FlowNode>,
    pub edges: Vec<FlowEdge>,
    // Flow Lock Security Envelope
    pub is_locked: Option<bool>,
    pub lock_salt: Option<String>,
    pub lock_hash: Option<String>,
    pub editable_fields: Option<Vec<String>>,
}
