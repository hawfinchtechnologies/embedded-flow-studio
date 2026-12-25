use super::*;
use crate::core::graph::{FlowEdge, FlowNode, FlowNodeData};
use crate::core::validator_sensor_rules::validate_sensor_graph_rules;
use crate::targets::TargetRegistry;

fn make_node(id: &str, node_type: &str, data: FlowNodeData) -> FlowNode {
    FlowNode {
        id: id.into(),
        node_type: node_type.into(),
        position: None,
        data,
    }
}

fn make_edge(id: &str, src: &str, sh: &str, tgt: &str, th: &str) -> FlowEdge {
    FlowEdge {
        id: id.into(),
        source: src.into(),
        source_handle: Some(sh.into()),
        target: tgt.into(),
        target_handle: Some(th.into()),
        animated: None,
    }
}

#[test]
fn test_valid_sensor_pipeline_flow() {
    let registry = TargetRegistry::new();
    let graph = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("timer1", "interval_timer", FlowNodeData {
                interval_ms: Some(1000),
                one_shot: Some(false),
                start_on_boot: Some(true),
                ..Default::default()
            }),
            make_node("adc1", "adc_in", FlowNodeData {
                adc_pin: Some(34),
                attenuation: Some("11db".into()),
                voltage_ref: Some(3.3),
                samples_avg: Some(8),
                ..Default::default()
            }),
            make_node("filter1", "signal_filter", FlowNodeData {
                filter_type: Some("ema".into()),
                alpha: Some(0.25),
                ..Default::default()
            }),
            make_node("rate1", "rate_limiter", FlowNodeData {
                mode: Some("rate".into()),
                min_interval_ms: Some(500),
                ..Default::default()
            }),
            make_node("fmt1", "string_format", FlowNodeData {
                template: Some("{\"v\":{{slot_0}}}".into()),
                input_count: Some(1),
                ..Default::default()
            }),
        ],
        edges: vec![
            make_edge("e1", "timer1", "trigger", "adc1", "trigger"),
            make_edge("e2", "adc1", "voltage", "filter1", "in"),
            make_edge("e3", "filter1", "out", "rate1", "in"),
            make_edge("e4", "rate1", "out", "fmt1", "slot_0"),
        ],
        ..Default::default()
    };

    let report = GraphValidator::validate(&graph, &registry);
    assert_eq!(report.error_count, 0, "Expected 0 errors, got: {:?}", report.diagnostics);
    assert!(report.is_valid);
}

#[test]
fn test_adc_in_validation_errors_and_warnings() {
    let registry = TargetRegistry::new();

    // 1. Non-ADC pin (GPIO 16 on ESP32 does not support ADC)
    let g1 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("a1", "adc_in", FlowNodeData { pin: Some(16), ..Default::default() })],
        edges: vec![],
        ..Default::default()
    };
    let r1 = GraphValidator::validate(&g1, &registry);
    assert!(r1.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("does not support ADC")));

    // 2. Wi-Fi active + ADC2 pin (GPIO 4 is ADC2_CH0 on ESP32)
    let g2 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("w1", "wifi", FlowNodeData::default()),
            make_node("a2", "adc_in", FlowNodeData { pin: Some(4), ..Default::default() }),
        ],
        edges: vec![],
        ..Default::default()
    };
    let r2 = GraphValidator::validate(&g2, &registry);
    assert!(r2.diagnostics.iter().any(|d| d.severity == "WARNING" && d.message.contains("belongs to ADC2")));

    // 3. Invalid attenuation and out of bounds voltageRef
    let g3 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("a3", "adc_in", FlowNodeData {
            pin: Some(34),
            attenuation: Some("20db".into()),
            voltage_ref: Some(6.0),
            samples_avg: Some(0),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let r3 = GraphValidator::validate(&g3, &registry);
    assert!(r3.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("Invalid attenuation")));
    assert!(r3.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("Voltage reference")));
    assert!(r3.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("sample average count must be at least 1")));
}

#[test]
fn test_adc2_wifi_order_invariance() {
    let registry = TargetRegistry::new();

    // Order invariance: adc_in node precedes wifi node in graph.nodes (ADC2 pin using adc_pin)
    let graph1 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("a1", "adc_in", FlowNodeData { adc_pin: Some(4), ..Default::default() }),
            make_node("w1", "wifi", FlowNodeData::default()),
        ],
        edges: vec![],
        ..Default::default()
    };
    let r1 = GraphValidator::validate(&graph1, &registry);
    assert!(r1.diagnostics.iter().any(|d| d.severity == "WARNING" && d.message.contains("belongs to ADC2")));

    // Order invariance: adc node precedes wifi node in graph.nodes (ADC2 pin using pin)
    let graph2 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![
            make_node("a2", "adc", FlowNodeData { pin: Some(4), ..Default::default() }),
            make_node("w2", "wifi", FlowNodeData::default()),
        ],
        edges: vec![],
        ..Default::default()
    };
    let r2 = GraphValidator::validate(&graph2, &registry);
    assert!(r2.diagnostics.iter().any(|d| d.severity == "WARNING" && d.message.contains("belongs to ADC2")));

    // Direct module function test
    let mut diags = Vec::new();
    validate_sensor_graph_rules(&graph1, &registry, &mut diags);
    assert!(diags.iter().any(|d| d.severity == "WARNING" && d.message.contains("belongs to ADC2")));
}

#[test]
fn test_interval_timer_validation() {
    let registry = TargetRegistry::new();

    // Zero interval -> ERROR
    let g1 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("t1", "interval_timer", FlowNodeData { interval_ms: Some(0), ..Default::default() })],
        edges: vec![],
        ..Default::default()
    };
    let r1 = GraphValidator::validate(&g1, &registry);
    assert!(r1.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("greater than 0 ms")));

    // Missing interval -> ERROR
    let g2 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("t2", "interval_timer", FlowNodeData::default())],
        edges: vec![],
        ..Default::default()
    };
    let r2 = GraphValidator::validate(&g2, &registry);
    assert!(r2.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("greater than 0 ms")));

    // Interval < 10ms -> WARNING
    let g3 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("t3", "interval_timer", FlowNodeData { interval_ms: Some(5), ..Default::default() })],
        edges: vec![],
        ..Default::default()
    };
    let r3 = GraphValidator::validate(&g3, &registry);
    assert!(r3.diagnostics.iter().any(|d| d.severity == "WARNING" && d.message.contains("Very low timer interval")));
}

#[test]
fn test_signal_filter_validation() {
    let registry = TargetRegistry::new();

    // Invalid filter type
    let g1 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("f1", "signal_filter", FlowNodeData { filter_type: Some("kalman_unsupported".into()), ..Default::default() })],
        edges: vec![],
        ..Default::default()
    };
    let r1 = GraphValidator::validate(&g1, &registry);
    assert!(r1.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("Invalid filter type")));

    // EMA alpha <= 0 or > 1
    let g2 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("f2", "signal_filter", FlowNodeData { filter_type: Some("ema".into()), alpha: Some(1.5), ..Default::default() })],
        edges: vec![],
        ..Default::default()
    };
    let r2 = GraphValidator::validate(&g2, &registry);
    assert!(r2.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("alpha (1.5) must be in range")));

    // SMA window size < 2 or > 64
    let g3 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("f3", "signal_filter", FlowNodeData { filter_type: Some("sma".into()), window_size: Some(100), ..Default::default() })],
        edges: vec![],
        ..Default::default()
    };
    let r3 = GraphValidator::validate(&g3, &registry);
    assert!(r3.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("Window size 100 is out of bounds")));
}

#[test]
fn test_string_format_and_rate_limiter_validation() {
    let registry = TargetRegistry::new();

    // String format: empty template
    let g1 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("s1", "string_format", FlowNodeData { template: Some("   ".into()), ..Default::default() })],
        edges: vec![],
        ..Default::default()
    };
    let r1 = GraphValidator::validate(&g1, &registry);
    assert!(r1.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("template cannot be empty")));

    // String format: references slot_3 with only 2 sockets
    let g2 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("s2", "string_format", FlowNodeData {
            template: Some("val={{slot_3}}".into()),
            input_count: Some(2),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let r2 = GraphValidator::validate(&g2, &registry);
    assert!(r2.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("Template references {{slot_3}} but only 2 socket(s)")));

    // Rate limiter: rate mode min_interval_ms == 0
    let g3 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("rl1", "rate_limiter", FlowNodeData { mode: Some("rate".into()), min_interval_ms: Some(0), ..Default::default() })],
        edges: vec![],
        ..Default::default()
    };
    let r3 = GraphValidator::validate(&g3, &registry);
    assert!(r3.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("Rate limiter minimum interval")));

    // Rate limiter: hysteresis upper < lower
    let g4 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("rl2", "rate_limiter", FlowNodeData {
            mode: Some("hysteresis".into()),
            upper_threshold: Some(1.0),
            lower_threshold: Some(3.0),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let r4 = GraphValidator::validate(&g4, &registry);
    assert!(r4.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("cannot be less than lower threshold")));

    // Rate limiter: hysteresis upper == lower -> WARNING
    let g5 = FlowGraph {
        target_id: "esp32".into(),
        nodes: vec![make_node("rl3", "rate_limiter", FlowNodeData {
            mode: Some("hysteresis".into()),
            upper_threshold: Some(2.5),
            lower_threshold: Some(2.5),
            ..Default::default()
        })],
        edges: vec![],
        ..Default::default()
    };
    let r5 = GraphValidator::validate(&g5, &registry);
    assert!(r5.diagnostics.iter().any(|d| d.severity == "WARNING" && d.message.contains("deadband has zero span")));
}
