use super::*;
use crate::core::graph::{FlowEdge, FlowNode, FlowNodeData};
use crate::targets::TargetRegistry;

fn wifi_node() -> FlowNode {
    FlowNode {
        id: "wifi1".into(),
        node_type: "wifi".into(),
        position: None,
        data: FlowNodeData {
            ssid: Some("FactoryNet".into()),
            password: Some("Secret123".into()),
            ..Default::default()
        },
    }
}

#[test]
fn test_modbus_tcp_address_range_overflow_rejected() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            wifi_node(),
            FlowNode {
                id: "mb_ovf".into(),
                node_type: "modbus_tcp".into(),
                position: None,
                data: FlowNodeData {
                    modbus_tcp_mode: Some("server".into()),
                    tcp_port: Some(502),
                    unit_id: Some(1),
                    start_address: Some(65_530),
                    reg_count: Some(10),
                    ..Default::default()
                },
            },
        ],
        edges: vec![],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.severity == "ERROR" && d.message.contains("exceeds maximum 16-bit address 65535")));
}

#[test]
fn test_modbus_tcp_fc03_write_inputs_and_reg_count_mismatch_warn() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            wifi_node(),
            FlowNode {
                id: "di1".into(),
                node_type: "gpio_in".into(),
                position: None,
                data: FlowNodeData { pin: Some(4), ..Default::default() },
            },
            FlowNode {
                id: "di2".into(),
                node_type: "gpio_in".into(),
                position: None,
                data: FlowNodeData { pin: Some(5), ..Default::default() },
            },
            FlowNode {
                id: "di3".into(),
                node_type: "gpio_in".into(),
                position: None,
                data: FlowNodeData { pin: Some(13), ..Default::default() },
            },
            FlowNode {
                id: "mb_fc03".into(),
                node_type: "modbus_tcp".into(),
                position: None,
                data: FlowNodeData {
                    modbus_tcp_mode: Some("client".into()),
                    server_ip: Some("192.168.1.50".into()),
                    tcp_port: Some(502),
                    unit_id: Some(1),
                    modbus_function: Some(3),
                    start_address: Some(0),
                    reg_count: Some(2),
                    ..Default::default()
                },
            },
        ],
        edges: vec![
            FlowEdge { id: "e1".into(), source: "di1".into(), source_handle: None, target: "mb_fc03".into(), target_handle: Some("writeVal".into()), animated: None },
            FlowEdge { id: "e2".into(), source: "di2".into(), source_handle: None, target: "mb_fc03".into(), target_handle: Some("writeVal_1".into()), animated: None },
            FlowEdge { id: "e3".into(), source: "di3".into(), source_handle: None, target: "mb_fc03".into(), target_handle: Some("writeVal_2".into()), animated: None },
        ],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.is_valid);
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.severity == "WARNING" && d.message.contains("set to FC03 (Read)")));
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.severity == "WARNING" && d.message.contains("exceeding configured Count (2)")));
}

#[test]
fn test_modbus_tcp_duplicate_server_port_warns() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            wifi_node(),
            FlowNode {
                id: "srv1".into(),
                node_type: "modbus_tcp".into(),
                position: None,
                data: FlowNodeData {
                    modbus_tcp_mode: Some("server".into()),
                    tcp_port: Some(502),
                    unit_id: Some(1),
                    start_address: Some(0),
                    reg_count: Some(4),
                    ..Default::default()
                },
            },
            FlowNode {
                id: "srv2".into(),
                node_type: "modbus_tcp".into(),
                position: None,
                data: FlowNodeData {
                    modbus_tcp_mode: Some("server".into()),
                    tcp_port: Some(502),
                    unit_id: Some(2),
                    start_address: Some(10),
                    reg_count: Some(4),
                    ..Default::default()
                },
            },
        ],
        edges: vec![],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.is_valid);
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.severity == "WARNING" && d.message.contains("shares TCP port 502")));
}

#[test]
fn test_modbus_tcp_empty_target_handle_from_timer_is_not_counted_as_write_edge() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            wifi_node(),
            FlowNode {
                id: "tmr1".into(),
                node_type: "interval_timer".into(),
                position: None,
                data: FlowNodeData { interval_ms: Some(1000), ..Default::default() },
            },
            FlowNode {
                id: "mb_fc03_poll".into(),
                node_type: "modbus_tcp".into(),
                position: None,
                data: FlowNodeData {
                    modbus_tcp_mode: Some("client".into()),
                    server_ip: Some("192.168.1.50".into()),
                    tcp_port: Some(502),
                    unit_id: Some(1),
                    modbus_function: Some(3),
                    start_address: Some(0),
                    reg_count: Some(2),
                    ..Default::default()
                },
            },
        ],
        edges: vec![FlowEdge {
            id: "e_tmr".into(),
            source: "tmr1".into(),
            source_handle: None,
            target: "mb_fc03_poll".into(),
            target_handle: Some("".into()),
            animated: None,
        }],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.is_valid);
    assert!(!report
        .diagnostics
        .iter()
        .any(|d| d.message.contains("set to FC03 (Read)")));
}
