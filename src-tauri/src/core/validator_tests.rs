use super::*;
use crate::core::graph::{FlowEdge, FlowNode, FlowNodeData};
use crate::targets::TargetRegistry;

#[test]
fn test_valid_flow() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode { id: "n1".into(), node_type: "gpio_in".into(), position: None, data: FlowNodeData { pin: Some(4), ..Default::default() } },
            FlowNode { id: "n2".into(), node_type: "gpio_out".into(), position: None, data: FlowNodeData { pin: Some(16), ..Default::default() } },
        ],
        edges: vec![FlowEdge { id: "e1".into(), source: "n1".into(), source_handle: None, target: "n2".into(), target_handle: None, animated: None }],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.is_valid);
}

#[test]
fn test_input_only_pin_as_output_fails() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode { id: "n1".into(), node_type: "gpio_out".into(), position: None, data: FlowNodeData { pin: Some(34), ..Default::default() } },
            FlowNode { id: "n2".into(), node_type: "pwm_out".into(), position: None, data: FlowNodeData { pin: Some(35), ..Default::default() } },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert_eq!(report.error_count, 2);
}

#[test]
fn test_duplicate_pin_conflict() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode { id: "n1".into(), node_type: "gpio_in".into(), position: None, data: FlowNodeData { pin: Some(4), ..Default::default() } },
            FlowNode { id: "n2".into(), node_type: "gpio_out".into(), position: None, data: FlowNodeData { pin: Some(4), ..Default::default() } },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
}

#[test]
fn test_rtc_wake_pin_and_mac_validation() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode { id: "p1".into(), node_type: "deep_sleep".into(), position: None, data: FlowNodeData { wake_pin: Some(18), ..Default::default() } },
            FlowNode { id: "en1".into(), node_type: "esp_now".into(), position: None, data: FlowNodeData { peer_mac: Some("INVALID_MAC".into()), ..Default::default() } },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report.diagnostics.iter().any(|d| d.message.contains("not an RTC-capable GPIO")));
    assert!(report.diagnostics.iter().any(|d| d.message.contains("Invalid ESP-NOW peer MAC")));
}

#[test]
fn test_pwm_bounds_and_custom_code_validation() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode {
                id: "pwm1".into(),
                node_type: "pwm_out".into(),
                position: None,
                data: FlowNodeData { pin: Some(18), frequency: Some(100_000_000), resolution: Some(8), ..Default::default() },
            },
            FlowNode {
                id: "code1".into(),
                node_type: "custom_code".into(),
                position: None,
                data: FlowNodeData { code_snippet: Some("int x = { 10; return x;".into()), ..Default::default() },
            },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report.diagnostics.iter().any(|d| d.message.contains("frequency 100000000Hz is out of bounds")));
    assert!(report.diagnostics.iter().any(|d| d.message.contains("unbalanced braces")));
}

#[test]
fn test_mqtt_sub_missing_wifi_validation() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode {
                id: "sub1".into(),
                node_type: "mqtt_sub".into(),
                position: None,
                data: FlowNodeData { topic: Some("factory/temp".into()), ..Default::default() },
            },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report.diagnostics.iter().any(|d| d.message.contains("Wi-Fi Station node is missing")));
}

#[test]
fn test_json_extract_validation() {
    let registry = TargetRegistry::new();
    let graph_empty = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode {
                id: "j1".into(),
                node_type: "json_extract".into(),
                position: None,
                data: FlowNodeData { json_key: Some("   ".into()), ..Default::default() },
            },
            FlowNode {
                id: "j2".into(),
                node_type: "json_extract".into(),
                position: None,
                data: FlowNodeData { json_key: Some("invalid..path".into()), ..Default::default() },
            },
            FlowNode {
                id: "j3".into(),
                node_type: "json_extract".into(),
                position: None,
                data: FlowNodeData { json_key: Some("telemetry.temp".into()), ..Default::default() },
            },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph_empty, &registry);
    assert!(report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("j1") && d.message.contains("JSON key path cannot be empty")));
    assert!(report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("j2") && d.message.contains("Invalid JSON key path")));
    assert!(!report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("j3") && d.severity == "ERROR"));
}

#[test]
fn test_math_map_validation() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode {
                id: "m_zero".into(),
                node_type: "math_map".into(),
                position: None,
                data: FlowNodeData { in_min: Some(10.0), in_max: Some(10.0), ..Default::default() },
            },
            FlowNode {
                id: "m_inv".into(),
                node_type: "math_map".into(),
                position: None,
                data: FlowNodeData { in_min: Some(100.0), in_max: Some(0.0), ..Default::default() },
            },
            FlowNode {
                id: "m_ok".into(),
                node_type: "math_map".into(),
                position: None,
                data: FlowNodeData { in_min: Some(0.0), in_max: Some(100.0), ..Default::default() },
            },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("m_zero") && d.message.contains("zero span")));
    assert!(report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("m_inv") && d.severity == "WARNING" && d.message.contains("greater than inMax")));
    assert!(!report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("m_ok") && (d.message.contains("zero span") || d.message.contains("greater than inMax"))));
}

#[test]
fn test_threshold_validation() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode {
                id: "th_bad".into(),
                node_type: "threshold".into(),
                position: None,
                data: FlowNodeData { operator: Some("INVALID_OP".into()), ..Default::default() },
            },
            FlowNode {
                id: "th_ok".into(),
                node_type: "threshold".into(),
                position: None,
                data: FlowNodeData { operator: Some(">=".into()), ..Default::default() },
            },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("th_bad") && d.message.contains("Invalid comparator operator")));
    assert!(!report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("th_ok") && d.message.contains("Invalid comparator operator")));
}

#[test]
fn test_mqtt_password_without_username_rejected() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "mqtt1".into(),
            node_type: "mqtt_pub".into(),
            position: None,
            data: FlowNodeData { topic: Some("factory/telemetry".into()), mqtt_password: Some("secret123".into()), ..Default::default() },
        }],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("mqtt1") && d.severity == "ERROR" && d.message.contains("password is provided without a username")));
}

#[test]
fn test_mqtt_port_zero_rejected() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "mqtt_zero".into(),
            node_type: "mqtt_pub".into(),
            position: None,
            data: FlowNodeData { port: Some(0), topic: Some("sensors/temp".into()), ..Default::default() },
        }],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("mqtt_zero") && d.severity == "ERROR" && d.message.contains("port 0 is reserved")));
}

#[test]
fn test_mqtt_authenticated_valid() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode { id: "w1".into(), node_type: "wifi".into(), position: None, data: FlowNodeData { ssid: Some("MySSID".into()), password: Some("pass".into()), ..Default::default() } },
            FlowNode {
                id: "mqtt_auth".into(),
                node_type: "mqtt_pub".into(),
                position: None,
                data: FlowNodeData {
                    broker: Some("broker.emqx.io".into()),
                    port: Some(1883),
                    topic: Some("esp32/telemetry".into()),
                    mqtt_username: Some("device_01".into()),
                    mqtt_password: Some("secret123".into()),
                    client_id: Some("esp32-custom-01".into()),
                    keep_alive: Some(60),
                    ..Default::default()
                },
            },
        ],
        edges: vec![FlowEdge { id: "e1".into(), source: "w1".into(), source_handle: None, target: "mqtt_auth".into(), target_handle: None, animated: None }],
        ..Default::default()
    };
    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.is_valid);
    assert!(!report.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("mqtt_auth") && d.severity == "ERROR"));
}

#[test]
fn test_mqtt_tls_credentials_validation() {
    let registry = TargetRegistry::new();
    let ca = "-----BEGIN CERTIFICATE-----\nMIID...-----END CERTIFICATE-----".to_string();
    let graph_invalid = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode { id: "w1".into(), node_type: "wifi".into(), position: None, data: FlowNodeData { ssid: Some("S".into()), password: Some("P".into()), ..Default::default() } },
            FlowNode {
                id: "tls1".into(),
                node_type: "mqtt_tls".into(),
                position: None,
                data: FlowNodeData { broker: Some("b".into()), tls_port: Some(8883), ca_cert: Some(ca.clone()), mqtt_password: Some("token".into()), ..Default::default() },
            },
        ],
        ..Default::default()
    };
    let report_inv = GraphValidator::validate(&graph_invalid, &registry);
    assert!(report_inv.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("tls1") && d.severity == "ERROR" && d.message.contains("password is provided without a username")));

    let graph_valid = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode { id: "w1".into(), node_type: "wifi".into(), position: None, data: FlowNodeData { ssid: Some("S".into()), password: Some("P".into()), ..Default::default() } },
            FlowNode {
                id: "tls2".into(),
                node_type: "mqtt_tls".into(),
                position: None,
                data: FlowNodeData { broker: Some("b".into()), tls_port: Some(8883), ca_cert: Some(ca), mqtt_username: Some("u".into()), mqtt_password: Some("p".into()), ..Default::default() },
            },
        ],
        ..Default::default()
    };
    let report_val = GraphValidator::validate(&graph_valid, &registry);
    assert!(!report_val.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("tls2") && d.message.contains("password is provided without a username")));
}

#[test]
fn test_empty_target_id_reports_no_target_silicon_selected() {
    let registry = TargetRegistry::new();
    for empty in ["", "   "] {
        let graph = FlowGraph { target_id: empty.into(), ..Default::default() };
        let report = GraphValidator::validate(&graph, &registry);
        assert!(!report.is_valid);
        assert_eq!(report.error_count, 1);
        assert!(report.diagnostics.iter().any(|d| d.message == "No Target Silicon selected."));
    }
    let unknown = FlowGraph { target_id: "unknown_mcu".into(), ..Default::default() };
    let report_unk = GraphValidator::validate(&unknown, &registry);
    assert!(!report_unk.is_valid);
    assert!(report_unk.diagnostics.iter().any(|d| d.message.contains("Unknown target hardware ID 'unknown_mcu'")));
}

