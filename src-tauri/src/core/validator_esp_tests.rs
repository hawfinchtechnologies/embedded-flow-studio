use super::*;
use crate::commands::ai_cmd::{explain_hardware_constraint, generate_flow_from_prompt};
use crate::core::graph::{FlowEdge, FlowNode, FlowNodeData};
use crate::targets::TargetRegistry;

fn n(id: &str, node_type: &str, data: FlowNodeData) -> FlowNode {
    FlowNode { id: id.into(), node_type: node_type.into(), position: None, data }
}

fn e(id: &str, src: &str, tgt: &str) -> FlowEdge {
    FlowEdge { id: id.into(), source: src.into(), source_handle: None, target: tgt.into(), target_handle: None, animated: None }
}

#[test]
fn test_registry_contains_s3_c3_c6_and_omits_flash_pins() {
    let reg = TargetRegistry::new();
    let s3 = reg.get("esp32s3").expect("esp32s3 registered");
    assert!(s3.supported_capabilities.contains(&"usb_native".to_string()));
    assert!(s3.supported_capabilities.contains(&"rtos_freertos".to_string()));
    for flash in 26..=32 {
        assert!(!s3.pins.iter().any(|p| p.number == flash), "S3 flash pin {flash} must be omitted");
    }

    let c3 = reg.get("esp32c3").expect("esp32c3 registered");
    for flash in 12..=17 {
        assert!(!c3.pins.iter().any(|p| p.number == flash), "C3 flash pin {flash} must be omitted");
    }

    let c6 = reg.get("esp32c6").expect("esp32c6 registered");
    assert!(c6.supported_capabilities.contains(&"wifi6".to_string()));
    assert!(c6.supported_capabilities.contains(&"ieee802154".to_string()));
    for flash in 24..=30 {
        assert!(!c6.pins.iter().any(|p| p.number == flash), "C6 flash pin {flash} must be omitted");
    }
    let e8266 = reg.get("esp8266").expect("esp8266 registered in Slice 3");
    for flash in 6..=11 {
        assert!(!e8266.pins.iter().any(|p| p.number == flash), "ESP8266 flash pin {flash} must be omitted");
    }
}

#[test]
fn test_forbidden_spi_flash_pins_blocked_across_fields_and_subflows() {
    let reg = TargetRegistry::new();
    for (target_id, flash_pin) in [("esp32s3", 28u32), ("esp32c3", 14u32), ("esp32c6", 26u32)] {
        let g = FlowGraph {
            target_id: target_id.into(),
            nodes: vec![
                n("out1", "gpio_out", FlowNodeData { pin: Some(flash_pin), ..Default::default() }),
                n("lora1", "lora_p2p", FlowNodeData { spi_cs_pin: Some(10), reset_pin: Some(flash_pin), irq_pin: Some(4), ..Default::default() }),
                n("sf1", "subflow", FlowNodeData {
                    subflow_nodes: Some(vec![n("sub_i2c", "i2c_sensor", FlowNodeData { i2c_sda: Some(flash_pin), i2c_scl: Some(7), ..Default::default() })]),
                    ..Default::default()
                }),
            ],
            edges: vec![],
            ..Default::default()
        };
        let rep = GraphValidator::validate(&g, &reg);
        assert!(!rep.is_valid, "{target_id} flash pin {flash_pin} must fail");
        for nid in ["out1", "lora1", "sub_i2c"] {
            assert!(
                rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some(nid) && d.message.contains("internal SPI flash")),
                "{target_id}: expected SPI flash ERROR on {nid}, got {:?}", rep.diagnostics
            );
        }
    }
}

#[test]
fn test_usb_and_s3_octal_psram_warnings() {
    let reg = TargetRegistry::new();
    let s3_g = FlowGraph {
        target_id: "esp32s3".into(),
        nodes: vec![
            n("usb_out", "gpio_out", FlowNodeData { pin: Some(19), ..Default::default() }),
            n("psram_out", "gpio_out", FlowNodeData { pin: Some(35), ..Default::default() }),
        ],
        edges: vec![e("e1", "usb_out", "psram_out")],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&s3_g, &reg);
    assert!(rep.is_valid, "USB/PSRAM are WARNINGs, not ERRORs: {:?}", rep.diagnostics);
    assert!(rep.diagnostics.iter().any(|d| d.severity == "WARNING" && d.pin == Some(19) && d.message.contains("native USB")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "WARNING" && d.pin == Some(35) && d.message.contains("Octal PSRAM")));

    for (tid, usb_pin) in [("esp32c3", 18u32), ("esp32c6", 12u32)] {
        let g = FlowGraph {
            target_id: tid.into(),
            nodes: vec![n("u1", "gpio_out", FlowNodeData { pin: Some(usb_pin), ..Default::default() })],
            edges: vec![],
            ..Default::default()
        };
        let r = GraphValidator::validate(&g, &reg);
        assert!(r.is_valid);
        assert!(r.diagnostics.iter().any(|d| d.severity == "WARNING" && d.pin == Some(usb_pin) && d.message.contains("native USB")));
    }
}

#[test]
fn test_adc2_wifi_warning_on_s3_and_c3_and_no_false_warning_on_c6() {
    let reg = TargetRegistry::new();
    // S3 GPIO 12 is ADC2 -> WARNING with Wi-Fi (even when ADC is inside subflow!)
    let s3 = FlowGraph {
        target_id: "esp32s3".into(),
        nodes: vec![
            n("w1", "wifi", FlowNodeData::default()),
            n("sf", "subflow", FlowNodeData {
                subflow_nodes: Some(vec![n("a_s3", "adc_in", FlowNodeData { adc_pin: Some(12), ..Default::default() })]),
                ..Default::default()
            }),
        ],
        edges: vec![],
        ..Default::default()
    };
    let r_s3 = GraphValidator::validate(&s3, &reg);
    assert!(r_s3.diagnostics.iter().any(|d| d.severity == "WARNING" && d.node_id.as_deref() == Some("a_s3") && d.message.contains("ADC2")));

    // C3 GPIO 5 is ADC2 -> WARNING with Wi-Fi
    let c3 = FlowGraph {
        target_id: "esp32c3".into(),
        nodes: vec![
            n("w1", "wifi", FlowNodeData::default()),
            n("a_c3", "adc_in", FlowNodeData { adc_pin: Some(5), ..Default::default() }),
        ],
        edges: vec![],
        ..Default::default()
    };
    let r_c3 = GraphValidator::validate(&c3, &reg);
    assert!(r_c3.diagnostics.iter().any(|d| d.severity == "WARNING" && d.message.contains("ADC2")));

    // C6 has NO ADC2 -> GPIO 0..6 with Wi-Fi must produce ZERO ADC2 warnings
    let c6 = FlowGraph {
        target_id: "esp32c6".into(),
        nodes: vec![
            n("w1", "wifi", FlowNodeData::default()),
            n("a_c6", "adc_in", FlowNodeData { adc_pin: Some(6), ..Default::default() }),
        ],
        edges: vec![e("e1", "w1", "a_c6")],
        ..Default::default()
    };
    let r_c6 = GraphValidator::validate(&c6, &reg);
    assert!(r_c6.is_valid);
    assert!(!r_c6.diagnostics.iter().any(|d| d.message.contains("ADC2")));
}

#[test]
fn test_ledc_channel_caps_on_s3_and_c3_c6() {
    let reg = TargetRegistry::new();
    // 9 PWM nodes on S3 (max 8) -> ERROR
    let s3_pins = [1, 2, 4, 5, 6, 7, 8, 9, 10];
    let s3_nodes: Vec<FlowNode> = s3_pins.iter().enumerate().map(|(i, &p)| {
        n(&format!("pwm_{i}"), "pwm_out", FlowNodeData { pin: Some(p), frequency: Some(5000), resolution: Some(8), ..Default::default() })
    }).collect();
    let r_s3 = GraphValidator::validate(&FlowGraph { target_id: "esp32s3".into(), nodes: s3_nodes, ..Default::default() }, &reg);
    assert!(!r_s3.is_valid);
    assert!(r_s3.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("at most 8 hardware LEDC")));

    // 7 PWM nodes on C3 (max 6) -> ERROR; channel index 6 on C6 -> ERROR
    let c3_pins = [0, 1, 3, 4, 5, 6, 7];
    let c3_nodes: Vec<FlowNode> = c3_pins.iter().enumerate().map(|(i, &p)| {
        n(&format!("pwm_{i}"), "pwm_out", FlowNodeData { pin: Some(p), frequency: Some(5000), resolution: Some(8), ..Default::default() })
    }).collect();
    let r_c3 = GraphValidator::validate(&FlowGraph { target_id: "esp32c3".into(), nodes: c3_nodes, ..Default::default() }, &reg);
    assert!(!r_c3.is_valid);
    assert!(r_c3.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("at most 6 hardware LEDC")));

    let c6_ch = FlowGraph {
        target_id: "esp32c6".into(),
        nodes: vec![n("pwm_hi", "pwm_out", FlowNodeData { pin: Some(10), pwm_channel: Some(6), ..Default::default() })],
        ..Default::default()
    };
    let r_c6 = GraphValidator::validate(&c6_ch, &reg);
    assert!(!r_c6.is_valid);
    assert!(r_c6.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("exceeds maximum channel index 5")));
}

#[test]
fn test_uart_port2_rejected_and_single_core_rtos_on_c3_c6() {
    let reg = TargetRegistry::new();
    for (tid, rx, tx) in [("esp32c3", 6u32, 7u32), ("esp32c6", 22u32, 23u32)] {
        // UART port 2 -> ERROR
        let bad_uart = FlowGraph {
            target_id: tid.into(),
            nodes: vec![n("u2", "uart_node", FlowNodeData { uart_port: Some(2), rx_pin: Some(rx), tx_pin: Some(tx), baud_rate: Some(115200), ..Default::default() })],
            ..Default::default()
        };
        let ru = GraphValidator::validate(&bad_uart, &reg);
        assert!(!ru.is_valid);
        assert!(ru.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("Serial1")));

        // RTOS Core 0 -> PASS; Core 1 -> ERROR
        let ok_rtos = FlowGraph {
            target_id: tid.into(),
            nodes: vec![n("t0", "rtos_task", FlowNodeData { core_id: Some(0), stack_size: Some(4096), priority: Some(1), task_name: Some("Task0".into()), ..Default::default() })],
            ..Default::default()
        };
        assert!(GraphValidator::validate(&ok_rtos, &reg).is_valid, "{tid} Core 0 RTOS must pass");

        let bad_rtos = FlowGraph {
            target_id: tid.into(),
            nodes: vec![n("t1", "rtos_task", FlowNodeData { core_id: Some(1), stack_size: Some(4096), priority: Some(1), task_name: Some("Task1".into()), ..Default::default() })],
            ..Default::default()
        };
        let rr = GraphValidator::validate(&bad_rtos, &reg);
        assert!(!rr.is_valid);
        assert!(rr.diagnostics.iter().any(|d| d.severity == "ERROR" && d.message.contains("Only Core 0 is available")));
    }
}

#[test]
fn test_deep_sleep_wake_pin_bounds_per_chip_and_wifi_capability_guards() {
    let reg = TargetRegistry::new();
    // S3: GPIO 21 valid, GPIO 38 invalid
    assert!(GraphValidator::validate(&FlowGraph {
        target_id: "esp32s3".into(),
        nodes: vec![n("ds", "deep_sleep", FlowNodeData { wake_pin: Some(21), ..Default::default() })],
        ..Default::default()
    }, &reg).is_valid);
    assert!(!GraphValidator::validate(&FlowGraph {
        target_id: "esp32s3".into(),
        nodes: vec![n("ds", "deep_sleep", FlowNodeData { wake_pin: Some(38), ..Default::default() })],
        ..Default::default()
    }, &reg).is_valid);

    // C3: GPIO 5 valid, GPIO 6 invalid
    assert!(GraphValidator::validate(&FlowGraph {
        target_id: "esp32c3".into(),
        nodes: vec![n("ds", "deep_sleep", FlowNodeData { wake_pin: Some(5), ..Default::default() })],
        ..Default::default()
    }, &reg).is_valid);
    assert!(!GraphValidator::validate(&FlowGraph {
        target_id: "esp32c3".into(),
        nodes: vec![n("ds", "deep_sleep", FlowNodeData { wake_pin: Some(6), ..Default::default() })],
        ..Default::default()
    }, &reg).is_valid);

    // C6: GPIO 7 valid, GPIO 10 invalid
    assert!(GraphValidator::validate(&FlowGraph {
        target_id: "esp32c6".into(),
        nodes: vec![n("ds", "deep_sleep", FlowNodeData { wake_pin: Some(7), ..Default::default() })],
        ..Default::default()
    }, &reg).is_valid);
    assert!(!GraphValidator::validate(&FlowGraph {
        target_id: "esp32c6".into(),
        nodes: vec![n("ds", "deep_sleep", FlowNodeData { wake_pin: Some(10), ..Default::default() })],
        ..Default::default()
    }, &reg).is_valid);

    // STM32 lacks Wi-Fi -> web_server & esp_now rejected
    let no_wifi = FlowGraph {
        target_id: "stm32f401".into(),
        nodes: vec![
            n("ws", "web_server", FlowNodeData::default()),
            n("en", "esp_now", FlowNodeData::default()),
        ],
        ..Default::default()
    };
    let r_nw = GraphValidator::validate(&no_wifi, &reg);
    assert!(!r_nw.is_valid);
    assert!(r_nw.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("ws") && d.message.contains("Wi-Fi")));
    assert!(r_nw.diagnostics.iter().any(|d| d.node_id.as_deref() == Some("en") && d.message.contains("Wi-Fi")));
}

#[tokio::test]
async fn test_ai_advisor_and_prompt_defaults_for_s3_c3_c6() {
    let s3_psram = explain_hardware_constraint("esp32s3".into(), "Can I use GPIO 35 on N8R8 PSRAM?".into()).await.unwrap();
    assert_eq!(s3_psram.severity, "WARNING");
    assert!(s3_psram.topic.contains("Octal PSRAM"));

    let c3_flash = explain_hardware_constraint("esp32c3".into(), "Can I wire LED to GPIO 14?".into()).await.unwrap();
    assert_eq!(c3_flash.severity, "CRITICAL");
    assert!(c3_flash.topic.contains("SPI Flash"));

    let c6_adc = explain_hardware_constraint("esp32c6".into(), "Does ADC work with Wi-Fi 6?".into()).await.unwrap();
    assert_eq!(c6_adc.severity, "INFO");
    assert!(c6_adc.explanation.contains("no ADC2"));

    let c3_flow = generate_flow_from_prompt("Read soil moisture and trigger relay".into(), "esp32c3".into()).await.unwrap();
    assert_eq!(c3_flow.target_id, "esp32c3");
    assert!(c3_flow.nodes.iter().any(|x| x.node_type == "adc_in" && x.data.adc_pin == Some(1)));
    assert!(c3_flow.nodes.iter().any(|x| x.node_type == "gpio_out" && x.data.pin == Some(10)));
}
