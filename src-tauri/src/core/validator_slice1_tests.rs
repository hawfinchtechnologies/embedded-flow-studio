use super::*;
use crate::core::graph::{FlowEdge, FlowNode, FlowNodeData};
use crate::targets::TargetRegistry;

fn node(id: &str, node_type: &str, data: FlowNodeData) -> FlowNode {
    FlowNode {
        id: id.into(),
        node_type: node_type.into(),
        position: None,
        data,
    }
}

fn edge(id: &str, source: &str, target: &str) -> FlowEdge {
    FlowEdge {
        id: id.into(),
        source: source.into(),
        source_handle: None,
        target: target.into(),
        target_handle: None,
        animated: None,
    }
}

#[test]
fn test_shared_i2c_bus_pins_across_sensor_and_oled_are_allowed() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            node(
                "i2c_bmp",
                "i2c_sensor",
                FlowNodeData {
                    i2c_sda: Some(21),
                    i2c_scl: Some(22),
                    i2c_addr: Some(0x76),
                    poll_interval_ms: Some(1000),
                    ..Default::default()
                },
            ),
            node(
                "oled1",
                "oled_display",
                FlowNodeData {
                    i2c_sda: Some(21),
                    i2c_scl: Some(22),
                    i2c_addr: Some(0x3C),
                    display_title: Some("Env".into()),
                    ..Default::default()
                },
            ),
        ],
        edges: vec![edge("e1", "i2c_bmp", "oled1")],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.is_valid, "Expected shared I2C bus to pass, got: {:?}", report.diagnostics);
    assert_eq!(report.error_count, 0);
}

#[test]
fn test_i2c_sda_collision_with_gpio_out_is_rejected() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            node(
                "i2c1",
                "i2c_sensor",
                FlowNodeData {
                    i2c_sda: Some(21),
                    i2c_scl: Some(22),
                    i2c_addr: Some(0x76),
                    ..Default::default()
                },
            ),
            node(
                "led1",
                "gpio_out",
                FlowNodeData {
                    pin: Some(21),
                    ..Default::default()
                },
            ),
        ],
        edges: vec![edge("e1", "i2c1", "led1")],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.severity == "ERROR" && d.pin == Some(21) && d.message.contains("Hardware conflict")));
}

#[test]
fn test_i2c_sda_scl_role_swap_conflict_is_rejected() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            node(
                "i2c1",
                "i2c_sensor",
                FlowNodeData {
                    i2c_sda: Some(21),
                    i2c_scl: Some(22),
                    i2c_addr: Some(0x76),
                    ..Default::default()
                },
            ),
            node(
                "oled1",
                "oled_display",
                FlowNodeData {
                    i2c_sda: Some(22),
                    i2c_scl: Some(21),
                    i2c_addr: Some(0x3C),
                    ..Default::default()
                },
            ),
        ],
        edges: vec![edge("e1", "i2c1", "oled1")],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.severity == "ERROR" && d.message.contains("Hardware conflict")));
}

#[test]
fn test_uart_rx_tx_collision_with_gpio_out_is_rejected() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            node(
                "uart1",
                "uart_node",
                FlowNodeData {
                    uart_port: Some(2),
                    rx_pin: Some(16),
                    tx_pin: Some(17),
                    baud_rate: Some(115200),
                    ..Default::default()
                },
            ),
            node(
                "relay1",
                "gpio_out",
                FlowNodeData {
                    pin: Some(16),
                    ..Default::default()
                },
            ),
        ],
        edges: vec![edge("e1", "uart1", "relay1")],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.severity == "ERROR" && d.pin == Some(16) && d.message.contains("Hardware conflict")));
}

#[test]
fn test_nested_subflow_nodes_are_validated_against_target_and_conflicts() {
    let registry = TargetRegistry::new();
    let bad_nested = node(
        "nested_ble",
        "ble_notify",
        FlowNodeData {
            device_name: Some("SubBLE".into()),
            service_uuid: Some("180D".into()),
            char_uuid: Some("2A37".into()),
            ..Default::default()
        },
    );
    let nested_gpio = node(
        "nested_out",
        "gpio_out",
        FlowNodeData {
            pin: Some(4),
            ..Default::default()
        },
    );
    let graph = FlowGraph {
        target_id: "stm32f401".into(),
        nodes: vec![
            node(
                "top_in",
                "gpio_in",
                FlowNodeData {
                    pin: Some(4),
                    ..Default::default()
                },
            ),
            node(
                "sf1",
                "subflow",
                FlowNodeData {
                    subflow_name: Some("RadioBlock".into()),
                    subflow_nodes: Some(vec![bad_nested, nested_gpio]),
                    ..Default::default()
                },
            ),
        ],
        edges: vec![edge("e1", "top_in", "sf1")],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(!report.is_valid);
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.node_id.as_deref() == Some("nested_ble") && d.message.contains("Bluetooth Low Energy")));
    assert!(report
        .diagnostics
        .iter()
        .any(|d| d.severity == "ERROR" && d.pin == Some(4) && d.message.contains("Hardware conflict")));
}

#[test]
fn test_deep_sleep_web_server_warning_uses_target_name() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "rp2040".into(),
        nodes: vec![
            node("web1", "web_server", FlowNodeData::default()),
            node(
                "sleep1",
                "deep_sleep",
                FlowNodeData {
                    sleep_seconds: Some(30),
                    ..Default::default()
                },
            ),
        ],
        edges: vec![],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.diagnostics.iter().any(|d| {
        d.severity == "WARNING"
            && d.suggestion
                .as_deref()
                .map(|s| s.contains("Raspberry Pi Pico") && !s.contains("ESP32"))
                .unwrap_or(false)
    }));
}

#[test]
fn test_subflow_max_nesting_depth_guard_and_domain_graph_rules() {
    let registry = TargetRegistry::new();

    // Build a 9-level nested subflow chain (depths 0..=8) so depth >= MAX_SUBFLOW_DEPTH (8) triggers ERROR
    let mut current = node(
        "sf_leaf",
        "subflow",
        FlowNodeData {
            subflow_name: Some("Leaf".into()),
            subflow_nodes: Some(vec![node(
                "deep_out",
                "gpio_out",
                FlowNodeData { pin: Some(2), ..Default::default() },
            )]),
            ..Default::default()
        },
    );
    for lvl in (0..8).rev() {
        current = node(
            &format!("sf_lvl_{lvl}"),
            "subflow",
            FlowNodeData {
                subflow_name: Some(format!("Level {lvl}")),
                subflow_nodes: Some(vec![current]),
                ..Default::default()
            },
        );
    }

    let deep_graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![current],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&deep_graph, &registry);
    assert!(!rep.is_valid);
    assert!(rep.diagnostics.iter().any(|d| {
        d.severity == "ERROR"
            && d.node_id.as_deref() == Some("sf_leaf")
            && d.message.contains("exceeds maximum nesting depth of 8")
    }));

    // Domain graph rule: modbus_tcp inside a subflow without Wi-Fi must fail validation
    let subflow_domain = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![node(
            "sf_ent",
            "subflow",
            FlowNodeData {
                subflow_nodes: Some(vec![node(
                    "nested_mb",
                    "modbus_tcp",
                    FlowNodeData {
                        server_ip: Some("192.168.1.50".into()),
                        unit_id: Some(1),
                        ..Default::default()
                    },
                )]),
                ..Default::default()
            },
        )],
        edges: vec![],
        ..Default::default()
    };
    let dom_rep = GraphValidator::validate(&subflow_domain, &registry);
    assert!(!dom_rep.is_valid);
    assert!(dom_rep
        .diagnostics
        .iter()
        .any(|d| d.severity == "ERROR" && d.message.contains("Wi-Fi Station node is missing")));
}
