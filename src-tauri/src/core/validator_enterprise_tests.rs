use super::*;
use crate::core::graph::{FlowEdge, FlowNode, FlowNodeData};
use crate::targets::TargetRegistry;

#[test]
fn test_spi_cs_pin_conflict_and_input_only_rejected() {
    let registry = TargetRegistry::new();

    // 1. Input-only CS pin (GPIO 36 is input-only on ESP32)
    let graph_in = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "sd1".into(),
            node_type: "spi_device".into(),
            position: None,
            data: FlowNodeData {
                spi_cs_pin: Some(36),
                sd_file_name: Some("/log.txt".into()),
                max_file_size_kb: Some(512),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_in = GraphValidator::validate(&graph_in, &registry);
    assert!(!report_in.is_valid);
    assert!(report_in.diagnostics.iter().any(|d| d.message.contains("input-only")));

    // 2. Missing CS pin
    let graph_no_cs = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "sd2".into(),
            node_type: "spi_device".into(),
            position: None,
            data: FlowNodeData {
                sd_file_name: Some("/log.txt".into()),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_no_cs = GraphValidator::validate(&graph_no_cs, &registry);
    assert!(!report_no_cs.is_valid);
    assert!(report_no_cs.diagnostics.iter().any(|d| d.message.contains("Chip Select (CS) pin is required")));

    // 3. Invalid filename and bounds
    let graph_bounds = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "sd3".into(),
            node_type: "spi_device".into(),
            position: None,
            data: FlowNodeData {
                spi_cs_pin: Some(5),
                sd_file_name: Some("invalid path with spaces & chars".into()),
                max_file_size_kb: Some(99_999_999),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_bounds = GraphValidator::validate(&graph_bounds, &registry);
    assert!(!report_bounds.is_valid);
    assert!(report_bounds.diagnostics.iter().any(|d| d.message.contains("out of valid bounds")));
}

#[test]
fn test_freertos_task_core_affinity_and_stack_bounds() {
    let registry = TargetRegistry::new();

    // 1. Invalid Core ID (2 is invalid for dual-core)
    let graph_core = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "task1".into(),
            node_type: "rtos_task".into(),
            position: None,
            data: FlowNodeData {
                core_id: Some(2),
                stack_size: Some(4096),
                priority: Some(1),
                task_name: Some("ValidTask".into()),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_core = GraphValidator::validate(&graph_core, &registry);
    assert!(!report_core.is_valid);
    assert!(report_core.diagnostics.iter().any(|d| d.message.contains("Core ID '2' is invalid")));

    // 2. Stack size out of bounds (< 2048)
    let graph_stack = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "task2".into(),
            node_type: "rtos_task".into(),
            position: None,
            data: FlowNodeData {
                core_id: Some(1),
                stack_size: Some(1024),
                priority: Some(1),
                task_name: Some("TaskSmall".into()),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_stack = GraphValidator::validate(&graph_stack, &registry);
    assert!(!report_stack.is_valid);
    assert!(report_stack.diagnostics.iter().any(|d| d.message.contains("stack size 1024 bytes is out of valid bounds")));

    // 3. Priority out of bounds (> 24)
    let graph_prio = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "task3".into(),
            node_type: "rtos_task".into(),
            position: None,
            data: FlowNodeData {
                priority: Some(30),
                task_name: Some("HighTask".into()),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_prio = GraphValidator::validate(&graph_prio, &registry);
    assert!(!report_prio.is_valid);
    assert!(report_prio.diagnostics.iter().any(|d| d.message.contains("priority 30 is out of valid range")));

    // 4. STM32 target does not support task pinning
    let graph_stm = FlowGraph {
        target_id: "stm32f401".into(),
        nodes: vec![FlowNode {
            id: "task4".into(),
            node_type: "rtos_task".into(),
            position: None,
            data: FlowNodeData {
                core_id: Some(0),
                task_name: Some("StmTask".into()),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_stm = GraphValidator::validate(&graph_stm, &registry);
    assert!(!report_stm.is_valid);
    assert!(report_stm.diagnostics.iter().any(|d| d.message.contains("does not support FreeRTOS task core pinning")));
}

#[test]
fn test_modbus_tcp_validation_rules() {
    let registry = TargetRegistry::new();

    // 1. Missing Wi-Fi node
    let graph_no_wifi = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![FlowNode {
            id: "mb1".into(),
            node_type: "modbus_tcp".into(),
            position: None,
            data: FlowNodeData {
                server_ip: Some("192.168.1.50".into()),
                tcp_port: Some(502),
                unit_id: Some(1),
                modbus_function: Some(3),
                start_address: Some(100),
                reg_count: Some(10),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_no_wifi = GraphValidator::validate(&graph_no_wifi, &registry);
    assert!(!report_no_wifi.is_valid);
    assert!(report_no_wifi.diagnostics.iter().any(|d| d.message.contains("Wi-Fi Station node is missing")));

    // 2. Target without Wi-Fi (STM32)
    let graph_stm = FlowGraph {
        target_id: "stm32f401".into(),
        nodes: vec![FlowNode {
            id: "mb2".into(),
            node_type: "modbus_tcp".into(),
            position: None,
            data: FlowNodeData {
                server_ip: Some("10.0.0.1".into()),
                unit_id: Some(1),
                ..Default::default()
            },
        }],
        edges: vec![],
        ..Default::default()
    };
    let report_stm = GraphValidator::validate(&graph_stm, &registry);
    assert!(!report_stm.is_valid);
    assert!(report_stm.diagnostics.iter().any(|d| d.message.contains("does not support Wi-Fi")));

    // 3. Invalid server IP and register count
    let graph_bad_ip = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode {
                id: "w1".into(),
                node_type: "wifi".into(),
                position: None,
                data: FlowNodeData { ssid: Some("MyNet".into()), password: Some("SecretPass".into()), ..Default::default() },
            },
            FlowNode {
                id: "mb3".into(),
                node_type: "modbus_tcp".into(),
                position: None,
                data: FlowNodeData {
                    modbus_tcp_mode: Some("client".into()),
                    server_ip: Some("".into()),
                    reg_count: Some(200),
                    unit_id: Some(250),
                    ..Default::default()
                },
            },
        ],
        edges: vec![],
        ..Default::default()
    };
    let report_bad_ip = GraphValidator::validate(&graph_bad_ip, &registry);
    assert!(!report_bad_ip.is_valid);
    assert!(report_bad_ip.diagnostics.iter().any(|d| d.message.contains("remote server IP")));
    assert!(report_bad_ip.diagnostics.iter().any(|d| d.message.contains("register count 200 is out of valid range")));
    assert!(report_bad_ip.diagnostics.iter().any(|d| d.message.contains("Unit ID '250' is out of valid range")));
}

#[test]
fn test_complete_enterprise_flow_validates_cleanly() {
    let registry = TargetRegistry::new();

    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            FlowNode {
                id: "wifi1".into(),
                node_type: "wifi".into(),
                position: None,
                data: FlowNodeData { ssid: Some("FactoryNet".into()), password: Some("Pass1234".into()), ..Default::default() },
            },
            FlowNode {
                id: "sd1".into(),
                node_type: "spi_device".into(),
                position: None,
                data: FlowNodeData {
                    spi_cs_pin: Some(5),
                    sd_file_name: Some("/production_log.txt".into()),
                    max_file_size_kb: Some(1024),
                    prepend_timestamp: Some(true),
                    ..Default::default()
                },
            },
            FlowNode {
                id: "task1".into(),
                node_type: "rtos_task".into(),
                position: None,
                data: FlowNodeData {
                    core_id: Some(1),
                    stack_size: Some(4096),
                    priority: Some(2),
                    task_name: Some("LoggerTask".into()),
                    task_delay_ms: Some(100),
                    ..Default::default()
                },
            },
            FlowNode {
                id: "mb1".into(),
                node_type: "modbus_tcp".into(),
                position: None,
                data: FlowNodeData {
                    modbus_tcp_mode: Some("client".into()),
                    server_ip: Some("192.168.1.120".into()),
                    tcp_port: Some(502),
                    unit_id: Some(1),
                    modbus_function: Some(3),
                    start_address: Some(0),
                    reg_count: Some(10),
                    poll_interval_ms: Some(500),
                    ..Default::default()
                },
            },
        ],
        edges: vec![
            FlowEdge { id: "e1".into(), source: "task1".into(), source_handle: Some("tick".into()), target: "sd1".into(), target_handle: Some("trigger".into()), animated: Some(true) },
            FlowEdge { id: "e2".into(), source: "mb1".into(), source_handle: Some("reg0".into()), target: "sd1".into(), target_handle: Some("data".into()), animated: Some(true) },
        ],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert!(report.is_valid, "Expected valid enterprise flow, got diagnostics: {:?}", report.diagnostics);
    assert_eq!(report.error_count, 0);
}
