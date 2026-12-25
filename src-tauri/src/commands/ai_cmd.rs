use super::ai_esp_advice::{explain_esp32_family_constraint, prompt_default_pins};
use crate::core::graph::{FlowEdge, FlowGraph, FlowNode, FlowNodeData, NodePosition};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HardwareAdvice {
    pub pin: Option<u32>,
    pub topic: String,
    pub severity: String, // "INFO" | "WARNING" | "CRITICAL"
    pub explanation: String,
    pub recommendation: String,
    pub safe_alternatives: Vec<u32>,
}

fn extract_pin_from_query(query: &str) -> Option<u32> {
    let lower = query.to_lowercase();
    for token in lower.split(|c: char| !c.is_alphanumeric()) {
        let clean = token.strip_prefix("gpio").unwrap_or(token);
        let clean = clean.strip_prefix("pin").unwrap_or(clean);
        let clean = clean.strip_prefix("gp").unwrap_or(clean);
        if let Ok(num) = clean.parse::<u32>() {
            if num <= 48 {
                return Some(num);
            }
        }
    }
    None
}

#[tauri::command]
pub async fn explain_hardware_constraint(
    target_id: String,
    query: String,
) -> Result<HardwareAdvice, String> {
    let q = query.to_lowercase();
    let pin = extract_pin_from_query(&query);

    if let Some(esp_family_advice) = explain_esp32_family_constraint(&target_id, &q, pin) {
        return Ok(esp_family_advice);
    }

    if target_id == "esp32" {
        if pin == Some(12) || q.contains("gpio 12") || q.contains("mtdi") {
            return Ok(HardwareAdvice {
                pin: Some(12),
                topic: "ESP32 MTDI Strapping Pin Brownout Risk".to_string(),
                severity: "CRITICAL".to_string(),
                explanation: "GPIO 12 (MTDI) controls flash voltage selection (3.3V vs 1.8V). Pulling it HIGH at boot causes flash brownout and prevents boot.".to_string(),
                recommendation: "Avoid external pull-up resistors or relays on GPIO 12. Prefer standard GPIO pins.".to_string(),
                safe_alternatives: vec![16, 17, 18, 19, 21, 22, 23],
            });
        }
        if let Some(p) = pin {
            if [0, 2, 5, 15].contains(&p) || q.contains("strapping") {
                return Ok(HardwareAdvice {
                    pin: Some(p),
                    topic: "ESP32 Strapping Pin Boot Conflict".to_string(),
                    severity: "WARNING".to_string(),
                    explanation: format!("GPIO {} is a hardware strapping pin controlling ESP32 boot modes (UART/SPI/timing).", p),
                    recommendation: "Leave pin floating or default-pulled during power-on reset to avoid boot lockup.".to_string(),
                    safe_alternatives: vec![16, 17, 18, 19, 21, 22, 23],
                });
            }
            if [34, 35, 36, 39].contains(&p) {
                return Ok(HardwareAdvice {
                    pin: Some(p),
                    topic: "ESP32 Input-Only (GPI) Pin Restriction".to_string(),
                    severity: "WARNING".to_string(),
                    explanation: format!("GPIO {} is a GPI pin lacking output drivers and internal pull resistors.", p),
                    recommendation: "Use this pin exclusively for inputs (like ADC1 sensors) with external pull-ups.".to_string(),
                    safe_alternatives: vec![4, 16, 17, 18, 19, 21, 22, 23],
                });
            }
        }
        if q.contains("adc2") || q.contains("wifi") || pin.is_some_and(|p| [0, 2, 4, 12, 13, 14, 15, 25, 26, 27].contains(&p)) {
            return Ok(HardwareAdvice {
                pin,
                topic: "ESP32 ADC2 & Wi-Fi Subsystem Coexistence".to_string(),
                severity: "WARNING".to_string(),
                explanation: "ADC2 channels share internal SAR ADC hardware with the Wi-Fi RF subsystem. When Wi-Fi is active, ADC2 analog reads fail.".to_string(),
                recommendation: "Use ADC1 channels (GPIO 32, 33, 34, 35, 36, 39) for analog readings when Wi-Fi/MQTT is enabled.".to_string(),
                safe_alternatives: vec![32, 33, 34, 35, 36, 39],
            });
        }
    } else if target_id == "rp2040" && (q.contains("adc") || q.contains("analog")) {
        return Ok(HardwareAdvice {
            pin,
            topic: "RP2040 Dedicated ADC Channels".to_string(),
            severity: "INFO".to_string(),
            explanation: "On RP2040, only GP26, GP27, and GP28 are connected to the internal 12-bit 500ksps SAR ADC.".to_string(),
            recommendation: "Connect analog sensors to GP26 (ADC0), GP27 (ADC1), or GP28 (ADC2).".to_string(),
            safe_alternatives: vec![26, 27, 28],
        });
    }

    Ok(HardwareAdvice {
        pin,
        topic: "General Hardware Pin Advisory".to_string(),
        severity: "INFO".to_string(),
        explanation: format!("Hardware advisory for target '{}'. Confirm pin allocation does not conflict with active peripheral buses.", target_id),
        recommendation: "Refer to board schematic and pinout guide. Use standard digital GPIOs for basic logic.".to_string(),
        safe_alternatives: vec![16, 17, 18, 19, 21, 22, 23],
    })
}

#[tauri::command]
pub async fn generate_flow_from_prompt(
    prompt: String,
    target_id: String,
) -> Result<FlowGraph, String> {
    let p = prompt.to_lowercase();
    let (adc_def, out_def, sda_def, scl_def, lora_cs, lora_rst, lora_irq) =
        prompt_default_pins(&target_id);
    let mut node_specs: Vec<(&str, &str, FlowNodeData)> = Vec::new();

    // Check timer / interval
    if p.contains("timer") || p.contains("interval") || p.contains("every") || p.contains("periodic") || p.contains("sec") {
        node_specs.push(("interval_timer", "Timer Trigger", FlowNodeData {
            interval_ms: Some(if p.contains("30") { 30000 } else if p.contains("10") { 10000 } else { 5000 }),
            start_on_boot: Some(true),
            ..Default::default()
        }));
    }

    // Check sensor
    if p.contains("soil") || p.contains("adc") || p.contains("analog") || p.contains("moisture") || p.contains("potentiometer") {
        node_specs.push(("adc_in", "Analog Sensor", FlowNodeData {
            pin: Some(adc_def),
            adc_pin: Some(adc_def),
            attenuation: if target_id == "esp8266" { None } else { Some("11db".to_string()) },
            ..Default::default()
        }));
    } else if p.contains("i2c") || p.contains("sht31") || p.contains("bmp280") || p.contains("dht22") || p.contains("temp") {
        node_specs.push(("i2c_sensor", "I2C Sensor", FlowNodeData {
            sensor_type: Some("bmp280".to_string()),
            i2c_sda: Some(sda_def),
            i2c_scl: Some(scl_def),
            i2c_addr: Some(118),
            ..Default::default()
        }));
    } else if p.contains("lora") {
        node_specs.push(("lora_p2p", "LoRa Transceiver", FlowNodeData {
            frequency_mhz: Some(868.0),
            spreading_factor: Some(7),
            spi_cs_pin: Some(lora_cs),
            reset_pin: Some(lora_rst),
            irq_pin: Some(lora_irq),
            ..Default::default()
        }));
    }

    // Filter
    if p.contains("filter") || p.contains("smooth") || p.contains("average") {
        node_specs.push(("signal_filter", "Signal Filter", FlowNodeData {
            filter_type: Some("ema".to_string()),
            alpha: Some(0.2),
            ..Default::default()
        }));
    }

    // Threshold / comparison
    if p.contains("threshold") || p.contains("greater") || p.contains("exceed") || p.contains("check") {
        node_specs.push(("threshold", "Threshold Comparator", FlowNodeData {
            threshold: Some(25.0),
            operator: Some(">".to_string()),
            ..Default::default()
        }));
    }

    // Latch
    if p.contains("latch") || p.contains("alarm") || p.contains("lock") {
        node_specs.push(("latch", "Alarm Latch", FlowNodeData {
            initial_state: Some(false),
            ..Default::default()
        }));
    }

    // Outputs
    if p.contains("oled") || p.contains("display") {
        node_specs.push(("oled_display", "OLED Display", FlowNodeData {
            i2c_addr: Some(60),
            display_title: Some("Telemetry Hub".to_string()),
            ..Default::default()
        }));
    }
    if p.contains("relay") || p.contains("led") || p.contains("actuator") || p.contains("gpio") {
        node_specs.push(("gpio_out", "Actuator Relay", FlowNodeData {
            pin: Some(out_def),
            ..Default::default()
        }));
    }
    if p.contains("mqtt") || p.contains("publish") || p.contains("cloud") {
        node_specs.push(("mqtt_pub", "MQTT Publisher", FlowNodeData {
            topic: Some("factory/telemetry".to_string()),
            qos: Some(1),
            ..Default::default()
        }));
    }

    if node_specs.is_empty() {
        node_specs.push(("interval_timer", "Periodic Pulse", FlowNodeData { interval_ms: Some(1000), ..Default::default() }));
        node_specs.push(("adc_in", "Analog Input", FlowNodeData { pin: Some(adc_def), adc_pin: Some(adc_def), ..Default::default() }));
        node_specs.push(("threshold", "Limit Check", FlowNodeData { threshold: Some(2.5), ..Default::default() }));
        node_specs.push(("gpio_out", "Alarm LED", FlowNodeData { pin: Some(out_def), ..Default::default() }));
    }

    let mut nodes = Vec::new();
    let mut edges = Vec::new();

    for (i, (ntype, label, mut data)) in node_specs.into_iter().enumerate() {
        let node_id = format!("gen_node_{}_{}", i + 1, ntype);
        data.label = Some(label.to_string());
        nodes.push(FlowNode {
            id: node_id.clone(),
            node_type: ntype.to_string(),
            position: Some(NodePosition {
                x: 80.0 + (i as f64) * 260.0,
                y: 160.0,
            }),
            data,
        });

        if i > 0 {
            let prev_id = format!("gen_node_{}_{}", i, nodes[i - 1].node_type);
            edges.push(FlowEdge {
                id: format!("edge_{}_{}", i - 1, i),
                source: prev_id,
                source_handle: None,
                target: node_id,
                target_handle: None,
                animated: Some(true),
            });
        }
    }

    Ok(FlowGraph {
        target_id,
        nodes,
        edges,
        ..Default::default()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_explain_strapping_pin_gpio12() {
        let advice = explain_hardware_constraint("esp32".to_string(), "Can I use GPIO 12 for relay?".to_string())
            .await
            .unwrap();
        assert_eq!(advice.severity, "CRITICAL");
        assert_eq!(advice.pin, Some(12));
    }

    #[tokio::test]
    async fn test_explain_adc2_wifi_conflict() {
        let advice = explain_hardware_constraint("esp32".to_string(), "Why is ADC2 failing with Wi-Fi?".to_string())
            .await
            .unwrap();
        assert_eq!(advice.severity, "WARNING");
        assert!(advice.safe_alternatives.contains(&34));
    }

    #[tokio::test]
    async fn test_generate_flow_from_prompt() {
        let graph = generate_flow_from_prompt("Read soil moisture sensor every 5 seconds and trigger relay".to_string(), "esp32".to_string())
            .await
            .unwrap();
        assert!(graph.nodes.iter().any(|n| n.node_type == "interval_timer"));
        assert!(graph.nodes.iter().any(|n| n.node_type == "adc_in"));
        assert!(graph.nodes.iter().any(|n| n.node_type == "gpio_out"));
        assert_eq!(graph.edges.len(), graph.nodes.len() - 1);
    }
}
