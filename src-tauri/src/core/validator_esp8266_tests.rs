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

fn dummy_pem_ca() -> String {
    "-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END CERTIFICATE-----".into()
}

#[test]
fn test_esp8266_registry_pinout_and_capabilities() {
    let reg = TargetRegistry::new();
    let t = reg.get("esp8266").expect("esp8266 must be registered");
    assert_eq!(t.name, "ESP8266 (NodeMCU / D1 Mini)");
    assert_eq!(t.family, "ESP8266");
    assert_eq!(t.default_baud_rate, 115200);
    assert_eq!(t.pins.len(), 12);
    for flash in 6..=11 {
        assert!(!t.pins.iter().any(|p| p.number == flash));
    }
    let a0 = t.pins.iter().find(|p| p.number == 17).expect("A0 pin 17");
    assert!(a0.is_input_only);
    assert!(a0.capabilities.iter().any(|c| c == "ADC0"));
    for strap in [0, 2, 15] {
        assert!(t.pins.iter().find(|p| p.number == strap).unwrap().is_strapping_pin);
    }
    assert!(t.supported_capabilities.contains(&"wifi".to_string()));
    assert!(!t.supported_capabilities.contains(&"bluetooth_ble".to_string()));
    assert!(!t.supported_capabilities.contains(&"can_bus".to_string()));
    assert!(!t.supported_capabilities.contains(&"rtos_freertos".to_string()));
}

#[test]
fn test_esp8266_blocks_ble_and_rtos_including_inside_subflows() {
    let reg = TargetRegistry::new();
    let g = FlowGraph {
        target_id: "esp8266".into(),
        nodes: vec![
            n("ble1", "ble_notify", FlowNodeData { device_name: Some("Test".into()), service_uuid: Some("180D".into()), char_uuid: Some("2A37".into()), ..Default::default() }),
            n("rtos1", "rtos_task", FlowNodeData { core_id: Some(0), stack_size: Some(4096), priority: Some(1), task_name: Some("T0".into()), ..Default::default() }),
            n("sf", "subflow", FlowNodeData {
                subflow_nodes: Some(vec![
                    n("sub_ble", "ble_notify", FlowNodeData::default()),
                    n("sub_rtos", "rtos_task", FlowNodeData::default()),
                ]),
                ..Default::default()
            }),
        ],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&g, &reg);
    assert!(!rep.is_valid);
    for nid in ["ble1", "sub_ble"] {
        assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some(nid) && d.message.contains("BLE")));
    }
    for nid in ["rtos1", "sub_rtos"] {
        assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some(nid) && d.message.contains("FreeRTOS")));
    }
}

#[test]
fn test_esp8266_blocks_spi_flash_pins_and_enforces_gpio_pull_and_a0_rules() {
    let reg = TargetRegistry::new();
    let bad = FlowGraph {
        target_id: "esp8266".into(),
        nodes: vec![
            n("fl1", "gpio_out", FlowNodeData { pin: Some(8), ..Default::default() }),
            n("in_down", "gpio_in", FlowNodeData { pin: Some(4), pull: Some("down".into()), ..Default::default() }),
            n("in16_up", "gpio_in", FlowNodeData { pin: Some(16), pull: Some("up".into()), ..Default::default() }),
            n("in_a0", "gpio_in", FlowNodeData { pin: Some(17), ..Default::default() }),
            n("out_a0", "gpio_out", FlowNodeData { pin: Some(17), ..Default::default() }),
        ],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&bad, &reg);
    assert!(!rep.is_valid);
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("fl1") && d.message.contains("internal SPI flash")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("in_down") && d.message.contains("INPUT_PULLDOWN")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("in16_up") && d.message.contains("INPUT_PULLUP")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("in_a0") && d.message.contains("analog-only")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("out_a0") && d.message.contains("input-only")));

    // Positive: GPIO4 pull-up and GPIO16 pull-down pass cleanly
    let ok = FlowGraph {
        target_id: "esp8266".into(),
        nodes: vec![
            n("ok4", "gpio_in", FlowNodeData { pin: Some(4), pull: Some("up".into()), ..Default::default() }),
            n("ok16", "gpio_in", FlowNodeData { pin: Some(16), pull: Some("down".into()), ..Default::default() }),
            n("ok5", "gpio_out", FlowNodeData { pin: Some(5), ..Default::default() }),
        ],
        edges: vec![e("e1", "ok4", "ok5"), e("e2", "ok16", "ok5")],
        ..Default::default()
    };
    assert!(GraphValidator::validate(&ok, &reg).is_valid);
}

#[test]
fn test_esp8266_pwm_adc_and_deep_sleep_rules() {
    let reg = TargetRegistry::new();
    let bad = FlowGraph {
        target_id: "esp8266".into(),
        nodes: vec![
            n("pwm16", "pwm_out", FlowNodeData { pin: Some(16), frequency: Some(1000), resolution: Some(10), ..Default::default() }),
            n("pwm_lo", "pwm_out", FlowNodeData { pin: Some(14), frequency: Some(50), resolution: Some(3), ..Default::default() }),
            n("pwm_hi", "pwm_out", FlowNodeData { pin: Some(12), frequency: Some(50000), resolution: Some(10), ..Default::default() }),
            n("adc_bad", "adc_in", FlowNodeData { adc_pin: Some(4), ..Default::default() }),
            n("ds_wake", "deep_sleep", FlowNodeData { wake_pin: Some(4), sleep_seconds: Some(14000), ..Default::default() }),
        ],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&bad, &reg);
    assert!(!rep.is_valid);
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("pwm16") && d.message.contains("GPIO16")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("pwm_lo") && d.message.contains("100-40000")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("pwm_lo") && d.message.contains("4-16")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("pwm_hi") && d.message.contains("100-40000")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("adc_bad") && d.message.contains("does not support ADC")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("ds_wake") && d.message.contains("wake pin 4")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "WARNING" && d.node_id.as_deref() == Some("ds_wake") && d.message.contains("deepSleepMax")));

    // Positive A0(17) ADC + matching PWM freq/res + mismatched PWM warning
    let mismatch = FlowGraph {
        target_id: "esp8266".into(),
        nodes: vec![
            n("adc_ok", "adc_in", FlowNodeData { adc_pin: Some(17), ..Default::default() }),
            n("p1", "pwm_out", FlowNodeData { pin: Some(14), frequency: Some(1000), resolution: Some(10), ..Default::default() }),
            n("p2", "pwm_out", FlowNodeData { pin: Some(12), frequency: Some(2000), resolution: Some(10), ..Default::default() }),
        ],
        edges: vec![e("e1", "adc_ok", "p1"), e("e2", "adc_ok", "p2")],
        ..Default::default()
    };
    let rm = GraphValidator::validate(&mismatch, &reg);
    assert!(rm.is_valid, "Mismatched PWM frequencies are WARNING not ERROR: {:?}", rm.diagnostics);
    assert!(rm.diagnostics.iter().any(|d| d.severity == "WARNING" && d.message.contains("global")));
}

#[test]
fn test_esp8266_soft_serial_lora_spi_mqtt_tls_and_timer_rules() {
    let reg = TargetRegistry::new();
    let bad = FlowGraph {
        target_id: "esp8266".into(),
        nodes: vec![
            n("u_a0", "uart_node", FlowNodeData { uart_port: Some(1), rx_pin: Some(17), tx_pin: Some(13), baud_rate: Some(230400), ..Default::default() }),
            n("mb_de", "modbus_rtu", FlowNodeData { slave_id: Some(1), rx_pin: Some(4), tx_pin: Some(5), de_pin: Some(4), baud_rate: Some(230400), ..Default::default() }),
            n("lora_bad", "lora_p2p", FlowNodeData { spi_cs_pin: Some(12), reset_pin: Some(5), irq_pin: Some(16), ..Default::default() }),
            n("spi_bad", "spi_device", FlowNodeData { spi_cs_pin: Some(14), ..Default::default() }),
            n("tmr", "interval_timer", FlowNodeData { interval_ms: Some(5), ..Default::default() }),
        ],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&bad, &reg);
    assert!(!rep.is_valid);
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("u_a0") && d.message.contains("analog-only")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "WARNING" && d.node_id.as_deref() == Some("u_a0") && d.message.contains("115200")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("mb_de") && d.message.contains("DE pin 4")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("lora_bad") && d.message.contains("GPIO16")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("lora_bad") && d.message.contains("HSPI")));
    assert!(rep.diagnostics.iter().any(|d| d.severity == "ERROR" && d.node_id.as_deref() == Some("spi_bad") && d.message.contains("HSPI")));
    // Timer warning must NOT mention FreeRTOS on ESP8266
    let tmr_warn = rep.diagnostics.iter().find(|d| d.node_id.as_deref() == Some("tmr") && d.severity == "WARNING").expect("timer <10ms warning");
    assert!(!tmr_warn.message.contains("FreeRTOS"), "ESP8266 timer warning must not mention FreeRTOS");

    // Two mqtt_tls nodes -> RAM budget warning
    let tls2 = FlowGraph {
        target_id: "esp8266".into(),
        nodes: vec![
            n("w", "wifi", FlowNodeData::default()),
            n("t1", "mqtt_tls", FlowNodeData { broker: Some("a.example.com".into()), tls_port: Some(8883), ca_cert: Some(dummy_pem_ca()), ..Default::default() }),
            n("t2", "mqtt_tls", FlowNodeData { broker: Some("b.example.com".into()), tls_port: Some(8883), ca_cert: Some(dummy_pem_ca()), ..Default::default() }),
        ],
        edges: vec![e("e1", "w", "t1"), e("e2", "w", "t2")],
        ..Default::default()
    };
    let rt = GraphValidator::validate(&tls2, &reg);
    assert!(rt.is_valid);
    assert!(rt.diagnostics.iter().any(|d| d.severity == "WARNING" && d.message.contains("45 KB")));
}

#[tokio::test]
async fn test_esp8266_ai_advisor_and_prompt_defaults() {
    let flash = explain_hardware_constraint("esp8266".into(), "Can I use GPIO 9?".into()).await.unwrap();
    assert_eq!(flash.severity, "CRITICAL");
    assert!(flash.topic.contains("SPI Flash"));

    let gpio16 = explain_hardware_constraint("esp8266".into(), "Can I use GPIO 16 for PWM?".into()).await.unwrap();
    assert_eq!(gpio16.severity, "WARNING");
    assert!(gpio16.explanation.contains("deep-sleep"));

    let a0 = explain_hardware_constraint("esp8266".into(), "How do I read analog A0?".into()).await.unwrap();
    assert_eq!(a0.pin, Some(17));
    assert!(a0.explanation.contains("10-bit"));

    let strap = explain_hardware_constraint("esp8266".into(), "Which ESP8266 pins are safe at boot?".into()).await.unwrap();
    assert_eq!(strap.severity, "WARNING");
    assert!(strap.topic.contains("Strapping"));

    let flow = generate_flow_from_prompt("Read soil moisture sensor and trigger relay".into(), "esp8266".into()).await.unwrap();
    assert_eq!(flow.target_id, "esp8266");
    assert!(flow.nodes.iter().any(|x| x.node_type == "adc_in" && x.data.adc_pin == Some(17)));
    assert!(flow.nodes.iter().any(|x| x.node_type == "gpio_out" && x.data.pin == Some(5)));

    let i2c_flow = generate_flow_from_prompt("Read bmp280 temperature".into(), "esp8266".into()).await.unwrap();
    assert!(i2c_flow.nodes.iter().any(|x| x.node_type == "i2c_sensor" && x.data.i2c_sda == Some(4) && x.data.i2c_scl == Some(5)));
}

#[test]
fn test_esp8266_tx_only_uart_rejects_input_only_a0_pin() {
    let reg = TargetRegistry::new();
    let g = FlowGraph {
        target_id: "esp8266".into(),
        nodes: vec![n(
            "u_tx_only",
            "uart_node",
            FlowNodeData { rx_pin: None, tx_pin: Some(17), baud_rate: Some(9600), ..Default::default() },
        )],
        ..Default::default()
    };
    let rep = GraphValidator::validate(&g, &reg);
    assert!(!rep.is_valid);
    assert!(rep.diagnostics.iter().any(|d| {
        d.severity == "ERROR"
            && d.node_id.as_deref() == Some("u_tx_only")
            && d.message.contains("input-only")
    }));
}
