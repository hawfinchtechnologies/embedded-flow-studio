use super::graph::{FlowGraph, FlowNode};
use super::validator::ValidationDiagnostic;
use super::validator_rules::collect_all_nodes;
use crate::targets::{get_esp_hardware_spec, TargetRegistry};

pub fn validate_sensor_graph_rules(
    graph: &FlowGraph,
    registry: &TargetRegistry,
    diagnostics: &mut Vec<ValidationDiagnostic>,
) {
    let target = match registry.get(&graph.target_id) {
        Some(t) => t,
        None => return,
    };
    let Some(spec) = get_esp_hardware_spec(&target.id) else {
        return;
    };
    if spec.adc2_pins.is_empty() {
        return;
    }

    let all_nodes = collect_all_nodes(&graph.nodes);
    let has_wifi = all_nodes.iter().any(|n| n.node_type == "wifi");
    if !has_wifi {
        return;
    }

    for node in all_nodes {
        if node.node_type == "adc_in" || node.node_type == "adc" {
            let effective_pin = node.data.pin.or(node.data.adc_pin);
            if let Some(pin) = effective_pin {
                let is_adc2 = spec.adc2_pins.contains(&pin)
                    || target
                        .pins
                        .iter()
                        .find(|p| p.number == pin)
                        .is_some_and(|pd| pd.capabilities.iter().any(|c| c.starts_with("ADC2")));
                if is_adc2 {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "WARNING".into(),
                        node_id: Some(node.id.clone()),
                        pin: Some(pin),
                        message: format!(
                            "Pin {pin} belongs to ADC2 on {}, which is shared with Wi-Fi hardware.",
                            spec.display_name
                        ),
                        suggestion: Some(format!(
                            "Use {} when Wi-Fi is active.",
                            spec.safe_adc_hint
                        )),
                    });
                }
            }
        }
    }
}

pub fn validate_sensor_node(
    node: &FlowNode,
    target_id: &str,
    diagnostics: &mut Vec<ValidationDiagnostic>,
) {
    match node.node_type.as_str() {
        "adc_in" => {
            let pin = node.data.pin.or(node.data.adc_pin);
            if let Some(ref atten) = node.data.attenuation {
                let valid_atten = ["0db", "2.5db", "6db", "11db", "12db"];
                if !valid_atten.contains(&atten.to_lowercase().as_str()) {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin,
                        message: format!("Invalid attenuation '{atten}'. Must be '0db', '2.5db', '6db', or '11db'."),
                        suggestion: Some("Select a supported ADC attenuation setting.".into()),
                    });
                }
            }

            if let Some(v) = node.data.voltage_ref {
                if !(0.1..=5.0).contains(&v) {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin,
                        message: format!("Voltage reference ({v}V) is out of bounds (0.1V - 5.0V)."),
                        suggestion: Some("Set voltage reference to board operating level (typically 3.3V).".into()),
                    });
                }
            }

            if let Some(0) = node.data.samples_avg {
                diagnostics.push(ValidationDiagnostic {
                    severity: "ERROR".into(),
                    node_id: Some(node.id.clone()),
                    pin,
                    message: "ADC sample average count must be at least 1.".into(),
                    suggestion: Some("Set sample averaging to 1, 4, 8, 16, or 32.".into()),
                });
            }
        }
        "interval_timer" => {
            match node.data.interval_ms {
                None | Some(0) => {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: "Interval timer period must be greater than 0 ms.".into(),
                        suggestion: Some("Set a positive interval in milliseconds (e.g. 1000ms).".into()),
                    });
                }
                Some(ms) if ms < 10 => {
                    let (msg, sugg) = if target_id == "esp8266" {
                        (
                            "Very low timer interval (<10ms) may starve Wi-Fi stack background tasks and trigger the software watchdog.",
                            "Consider an interval >= 10ms for reliable ESP8266 Wi-Fi and timer stability.",
                        )
                    } else {
                        (
                            "Very low timer interval (<10ms) may starve lower-priority background tasks.",
                            "Consider an interval >= 10ms for reliable multitasking.",
                        )
                    };
                    diagnostics.push(ValidationDiagnostic {
                        severity: "WARNING".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: msg.into(),
                        suggestion: Some(sugg.into()),
                    });
                }
                _ => {}
            }
        }
        "signal_filter" => {
            let filter_type = node.data.filter_type.as_deref().unwrap_or("ema");
            match filter_type {
                "ema" => {
                    if let Some(alpha) = node.data.alpha {
                        if alpha <= 0.0 || alpha > 1.0 {
                            diagnostics.push(ValidationDiagnostic {
                                severity: "ERROR".into(),
                                node_id: Some(node.id.clone()),
                                pin: None,
                                message: format!("EMA smoothing factor alpha ({alpha}) must be in range (0.0, 1.0]."),
                                suggestion: Some("Set alpha between 0.01 and 1.00 (e.g. 0.20 for smooth filtering).".into()),
                            });
                        }
                    }
                }
                "sma" | "median" => {
                    if let Some(size) = node.data.window_size {
                        if !(2..=64).contains(&size) {
                            diagnostics.push(ValidationDiagnostic {
                                severity: "ERROR".into(),
                                node_id: Some(node.id.clone()),
                                pin: None,
                                message: format!("Window size {size} is out of bounds (must be 2-64 samples)."),
                                suggestion: Some("Set window size between 3 and 16.".into()),
                            });
                        }
                    }
                }
                other => {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: format!("Invalid filter type '{other}'. Must be 'ema', 'sma', or 'median'."),
                        suggestion: Some("Choose a supported filter mode.".into()),
                    });
                }
            }
        }
        "string_format" => {
            let input_count = node.data.input_count.unwrap_or(2);
            match &node.data.template {
                None => {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: "String format template cannot be empty.".into(),
                        suggestion: Some("Provide a template string like '{\"val\":{{slot_0}}}'.".into()),
                    });
                }
                Some(tmpl) => {
                    if tmpl.trim().is_empty() {
                        diagnostics.push(ValidationDiagnostic {
                            severity: "ERROR".into(),
                            node_id: Some(node.id.clone()),
                            pin: None,
                            message: "String format template cannot be empty.".into(),
                            suggestion: Some("Provide a template string like '{\"val\":{{slot_0}}}'.".into()),
                        });
                    } else {
                        let mut start = 0;
                        while let Some(idx) = tmpl[start..].find("{{slot_") {
                            let slot_start = start + idx + 7;
                            if let Some(end) = tmpl[slot_start..].find("}}") {
                                let slot_str = &tmpl[slot_start..slot_start + end];
                                if let Ok(slot_idx) = slot_str.parse::<u32>() {
                                    if slot_idx >= input_count {
                                        diagnostics.push(ValidationDiagnostic {
                                            severity: "ERROR".into(),
                                            node_id: Some(node.id.clone()),
                                            pin: None,
                                            message: format!(
                                                "Template references {{{{slot_{slot_idx}}}}} but only {input_count} socket(s) configured."
                                            ),
                                            suggestion: Some("Increase input socket count or update template slots.".into()),
                                        });
                                    }
                                }
                                start = slot_start + end + 2;
                            } else {
                                break;
                            }
                        }
                    }
                }
            }
        }
        "rate_limiter" => {
            let mode = node.data.mode.as_deref().unwrap_or("rate");
            match mode {
                "rate" => {
                    if let Some(0) = node.data.min_interval_ms {
                        diagnostics.push(ValidationDiagnostic {
                            severity: "ERROR".into(),
                            node_id: Some(node.id.clone()),
                            pin: None,
                            message: "Rate limiter minimum interval must be greater than 0 ms.".into(),
                            suggestion: Some("Set minimum interval in milliseconds (e.g. 500ms).".into()),
                        });
                    }
                }
                "hysteresis" => {
                    if let (Some(upper), Some(lower)) = (node.data.upper_threshold, node.data.lower_threshold) {
                        if upper < lower {
                            diagnostics.push(ValidationDiagnostic {
                                severity: "ERROR".into(),
                                node_id: Some(node.id.clone()),
                                pin: None,
                                message: format!("Hysteresis upper threshold ({upper}) cannot be less than lower threshold ({lower})."),
                                suggestion: Some("Ensure upper threshold is greater than lower threshold.".into()),
                            });
                        } else if (upper - lower).abs() < f64::EPSILON {
                            diagnostics.push(ValidationDiagnostic {
                                severity: "WARNING".into(),
                                node_id: Some(node.id.clone()),
                                pin: None,
                                message: "Hysteresis deadband has zero span. Behaves as an unbuffered comparator.".into(),
                                suggestion: Some("Add hysteresis margin between upper and lower thresholds.".into()),
                            });
                        }
                    }
                }
                other => {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: format!("Invalid rate limiter mode '{other}'. Must be 'rate' or 'hysteresis'."),
                        suggestion: Some("Choose either 'rate' or 'hysteresis'.".into()),
                    });
                }
            }
        }
        _ => {}
    }
}
