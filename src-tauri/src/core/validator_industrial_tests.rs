use super::*;
use crate::core::graph::{FlowEdge, FlowNode, FlowNodeData};
use crate::targets::TargetRegistry;

fn make_node(id: &str, node_type: &str, data: FlowNodeData) -> FlowNode {
    FlowNode { id: id.into(), node_type: node_type.into(), position: None, data }
}

fn make_edge(id: &str, src: &str, tgt: &str) -> FlowEdge {
    FlowEdge { id: id.into(), source: src.into(), source_handle: None, target: tgt.into(), target_handle: None, animated: None }
}

#[test]
fn test_modbus_rtu_slave_id_and_de_pin_validation() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("mod1", "modbus_rtu", FlowNodeData {
            slave_id: Some(0),
            function_code: Some(1),
            poll_interval_ms: Some(20),
            de_pin: Some(4),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("slave ID")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("function code")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("too fast")));
}

#[test]
fn test_modbus_rtu_input_only_pin_rejected() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("mod2", "modbus_rtu", FlowNodeData {
            slave_id: Some(1),
            function_code: Some(3),
            poll_interval_ms: Some(100),
            de_pin: Some(34), // GPIO 34 is input-only on ESP32
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("input-only")));
}

#[test]
fn test_lora_frequency_and_spreading_factor_bounds() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("lora1", "lora_p2p", FlowNodeData {
            frequency_mhz: Some(300.0),
            spreading_factor: Some(5),
            bandwidth_khz: Some(300.0),
            coding_rate: Some(9),
            tx_power_dbm: Some(25),
            spi_cs_pin: Some(5),
            reset_pin: Some(14),
            irq_pin: Some(2),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Sub-1GHz range")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("spreading factor")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("bandwidth")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("coding rate")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Tx power")));
}

#[test]
fn test_lora_spi_pin_conflict_detection() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("lora2", "lora_p2p", FlowNodeData {
            frequency_mhz: Some(915.0),
            spreading_factor: Some(7),
            bandwidth_khz: Some(125.0),
            coding_rate: Some(5),
            tx_power_dbm: Some(17),
            spi_cs_pin: Some(5),
            reset_pin: Some(5), // Conflict CS == RST
            irq_pin: Some(2),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("CS, RST, and IRQ must each be assigned to distinct")));
}

#[test]
fn test_ota_missing_wifi_and_empty_password_rejected() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("ota1", "ota_update", FlowNodeData {
            ota_password: Some("".into()),
            ota_port: Some(3232),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Wi-Fi Station node")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("password cannot be empty")));
}

#[test]
fn test_ota_http_url_validation() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("w1", "wifi", FlowNodeData { ssid: Some("Wlan".into()), ..Default::default() }),
            make_node("ota2", "ota_update", FlowNodeData {
                ota_password: Some("admin123".into()),
                ota_mode: Some("http_ota".into()),
                http_endpoint: Some("ftp://bad-url".into()),
                ..Default::default()
            }),
        ],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("HTTP OTA endpoint is invalid")));
}

#[test]
fn test_mqtt_tls_certificate_pem_validation() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("w1", "wifi", FlowNodeData { ssid: Some("Wlan".into()), ..Default::default() }),
            make_node("tls1", "mqtt_tls", FlowNodeData {
                broker: Some("iot.amazonaws.com".into()),
                ca_cert: Some("MALFORMED_CERT".into()),
                ..Default::default()
            }),
        ],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Root CA certificate")));
}

#[test]
fn test_mqtt_tls_key_pair_matching_requirement() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("w1", "wifi", FlowNodeData { ssid: Some("Wlan".into()), ..Default::default() }),
            make_node("tls2", "mqtt_tls", FlowNodeData {
                broker: Some("iot.amazonaws.com".into()),
                ca_cert: Some("-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----".into()),
                client_cert: Some("-----BEGIN CERTIFICATE-----\nCLIENT\n-----END CERTIFICATE-----".into()),
                client_key: None, // Missing key for client cert
                ..Default::default()
            }),
        ],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Mutual TLS requires a matching client private key")));
}

#[test]
fn test_rp2040_adc_channel_bounds_enforced() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "rp2040".into(),
        nodes: vec![
            make_node("adc1", "adc_in", FlowNodeData { pin: Some(4), ..Default::default() }),
            make_node("sleep1", "deep_sleep", FlowNodeData { sleep_seconds: Some(10), ..Default::default() }),
        ],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Pin GP4 does not support ADC on target 'rp2040'")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("RP2040 deep sleep is not supported")));
}

#[test]
fn test_complete_industrial_gateway_flow_validates_cleanly() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("w1", "wifi", FlowNodeData { ssid: Some("FactoryNet".into()), ..Default::default() }),
            make_node("mod1", "modbus_rtu", FlowNodeData {
                slave_id: Some(1),
                function_code: Some(3),
                register_addr: Some(100),
                register_count: Some(2),
                de_pin: Some(4),
                poll_interval_ms: Some(1000),
                ..Default::default()
            }),
            make_node("fmt1", "string_format", FlowNodeData {
                template: Some("{\"kwh\":{{slot_0}}}".into()),
                ..Default::default()
            }),
            make_node("lora1", "lora_p2p", FlowNodeData {
                frequency_mhz: Some(915.0),
                spreading_factor: Some(7),
                bandwidth_khz: Some(125.0),
                coding_rate: Some(5),
                tx_power_dbm: Some(17),
                spi_cs_pin: Some(5),
                reset_pin: Some(14),
                irq_pin: Some(2),
                ..Default::default()
            }),
            make_node("ota1", "ota_update", FlowNodeData {
                ota_password: Some("factory-secret".into()),
                ota_port: Some(3232),
                ..Default::default()
            }),
        ],
        edges: vec![
            make_edge("e1", "mod1", "fmt1"),
            make_edge("e2", "fmt1", "lora1"),
        ],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.is_valid, "Expected valid flow, got errors: {:?}", rep.diagnostics);
    assert_eq!(rep.error_count, 0);
}
