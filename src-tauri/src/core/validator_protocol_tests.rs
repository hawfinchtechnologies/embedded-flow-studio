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
fn test_i2c_sensor_pin_conflict_and_address_validation() {
    let registry = TargetRegistry::new();

    // 1. SDA == SCL error
    let graph_same = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("i2c1", "i2c_sensor", FlowNodeData {
            i2c_sda: Some(21), i2c_scl: Some(21), i2c_addr: Some(0x76), ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph_same, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("same pin")));

    // 2. Input-only pin for I2C (GPIO 34 is input-only on ESP32)
    let graph_in = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("i2c2", "i2c_sensor", FlowNodeData {
            i2c_sda: Some(34), i2c_scl: Some(22), i2c_addr: Some(0x76), ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep2 = GraphValidator::validate(&graph_in, &registry);
    assert!(rep2.diagnostics.iter().any(|d| d.message.contains("input-only")));

    // 3. Invalid I2C address & fast poll interval
    let graph_addr = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("i2c3", "i2c_sensor", FlowNodeData {
            i2c_sda: Some(21), i2c_scl: Some(22), i2c_addr: Some(0x02), poll_interval_ms: Some(5), ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep3 = GraphValidator::validate(&graph_addr, &registry);
    assert!(rep3.diagnostics.iter().any(|d| d.message.contains("Invalid I2C address")));
    assert!(rep3.diagnostics.iter().any(|d| d.message.contains("too fast")));
}

#[test]
fn test_oled_display_address_and_title_length() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("oled1", "oled_display", FlowNodeData {
            i2c_addr: Some(0x40),
            display_title: Some("This Title Is Definitively Way Too Long For SSD1306".into()),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Invalid OLED I2C address")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("exceeds maximum 24 characters")));
}

#[test]
fn test_uart_node_pin_and_port_validation() {
    let registry = TargetRegistry::new();

    // 1. Port 0 error, RX == TX error, baud 0 error
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("uart1", "uart_node", FlowNodeData {
            uart_port: Some(0), rx_pin: Some(16), tx_pin: Some(16), baud_rate: Some(0), ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("UART port 0 is invalid")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("UART RX and TX cannot be assigned")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("baud rate must be greater than 0")));

    // 2. Input-only TX pin (GPIO 35 is input-only on ESP32)
    let graph_tx = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("uart2", "uart_node", FlowNodeData {
            uart_port: Some(2), rx_pin: Some(16), tx_pin: Some(35), baud_rate: Some(115200), ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep_tx = GraphValidator::validate(&graph_tx, &registry);
    assert!(rep_tx.diagnostics.iter().any(|d| d.message.contains("TX pin 35 (GPIO35) is input-only")));
}

#[test]
fn test_ble_notify_target_capability_and_uuid_validation() {
    let registry = TargetRegistry::new();

    // 1. Target STM32 does not support BLE
    let graph_stm = FlowGraph {
        target_id: "stm32f401".into(),
        nodes: vec![make_node("ble1", "ble_notify", FlowNodeData {
            device_name: Some("ValidName".into()), service_uuid: Some("180D".into()), char_uuid: Some("2A37".into()), ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep_stm = GraphValidator::validate(&graph_stm, &registry);
    assert!(rep_stm.diagnostics.iter().any(|d| d.message.contains("does not support Bluetooth Low Energy")));

    // 2. Name too long, identical UUIDs
    let graph_ble = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("ble2", "ble_notify", FlowNodeData {
            device_name: Some("This-BLE-Name-Is-Far-Too-Long-For-Advertising-Packet".into()),
            service_uuid: Some("4fafc201-1fb5-459e-8fcc-c5c9c331914b".into()),
            char_uuid: Some("4fafc201-1fb5-459e-8fcc-c5c9c331914b".into()),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let rep_ble = GraphValidator::validate(&graph_ble, &registry);
    assert!(rep_ble.diagnostics.iter().any(|d| d.message.contains("exceeds 29 bytes limit")));
    assert!(rep_ble.diagnostics.iter().any(|d| d.message.contains("Service UUID and Characteristic UUID must differ")));
}

#[test]
fn test_logic_gate_and_latch_and_counter_rules() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("gate1", "logic_gate", FlowNodeData {
                gate_type: Some("XNOR".into()), input_count: Some(5), ..Default::default()
            }),
            make_node("latch1", "latch", FlowNodeData {
                auto_reset_ms: Some(2), ..Default::default()
            }),
            make_node("counter1", "counter", FlowNodeData {
                max_count: Some(10), step_value: Some(15), output_on_every: Some(0), ..Default::default()
            }),
        ],
        edges: vec![],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&graph, &registry);
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Invalid logic gate type")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("input count 5 is invalid")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("Auto-reset time 2ms is very short")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("outputOnEvery must be at least 1")));
    assert!(rep.diagnostics.iter().any(|d| d.message.contains("exceeds max count (10)")));
}

#[test]
fn test_complete_protocol_display_pipeline() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("i2c1", "i2c_sensor", FlowNodeData {
                sensor_type: Some("bmp280".into()), i2c_sda: Some(21), i2c_scl: Some(22), i2c_addr: Some(0x76), poll_interval_ms: Some(1000), ..Default::default()
            }),
            make_node("oled1", "oled_display", FlowNodeData {
                display_title: Some("Smart Hub".into()), display_lines: Some(2), i2c_addr: Some(0x3C), flip_display: Some(false), show_progress_bar: Some(true), ..Default::default()
            }),
            make_node("uart1", "uart_node", FlowNodeData {
                uart_port: Some(2), baud_rate: Some(115200), rx_pin: Some(16), tx_pin: Some(17), uart_mode: Some("rxtx".into()), delimiter: Some("\n".into()), ..Default::default()
            }),
            make_node("ble1", "ble_notify", FlowNodeData {
                device_name: Some("ESP32-Hub".into()), service_uuid: Some("4fafc201-1fb5-459e-8fcc-c5c9c331914b".into()), char_uuid: Some("beb5483e-36e1-4688-b7f5-ea07361b26a8".into()), notify_on_change: Some(true), notify_interval_ms: Some(1000), ..Default::default()
            }),
            make_node("gate1", "logic_gate", FlowNodeData {
                gate_type: Some("AND".into()), input_count: Some(2), ..Default::default()
            }),
            make_node("latch1", "latch", FlowNodeData {
                initial_state: Some(false), auto_reset_ms: Some(100), invert_output: Some(false), ..Default::default()
            }),
            make_node("counter1", "counter", FlowNodeData {
                max_count: Some(100), step_value: Some(1), reset_on_overflow: Some(true), output_on_every: Some(1), ..Default::default()
            }),
        ],
        edges: vec![
            make_edge("e1", "i2c1", "oled1"),
            make_edge("e2", "i2c1", "ble1"),
            make_edge("e3", "uart1", "gate1"),
            make_edge("e4", "gate1", "latch1"),
            make_edge("e5", "latch1", "counter1"),
        ],
        ..Default::default()
    };

    let rep = GraphValidator::validate(&graph, &registry);
    assert_eq!(rep.error_count, 0, "Errors found: {:?}", rep.diagnostics);
    assert!(rep.is_valid);
}
