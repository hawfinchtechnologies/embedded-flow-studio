use super::graph::FlowNode;
use super::validator::ValidationDiagnostic;

pub const ESP32_RTC_PINS: [u32; 16] = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39];
pub const MAX_SUBFLOW_DEPTH: usize = 8;

/// Flattens top-level and nested subflow nodes up to `MAX_SUBFLOW_DEPTH` for graph-level checks.
pub(crate) fn collect_all_nodes(nodes: &[FlowNode]) -> Vec<&FlowNode> {
    fn walk<'a>(nodes: &'a [FlowNode], depth: usize, out: &mut Vec<&'a FlowNode>) {
        for node in nodes {
            out.push(node);
            if node.node_type == "subflow" && depth < MAX_SUBFLOW_DEPTH {
                if let Some(ref children) = node.data.subflow_nodes {
                    walk(children, depth + 1, out);
                }
            }
        }
    }
    let mut out = Vec::new();
    walk(nodes, 0, &mut out);
    out
}

pub fn is_valid_mac(mac: &str) -> bool {
    let parts: Vec<&str> = mac.split([':', '-']).collect();
    parts.len() == 6 && parts.iter().all(|p| p.len() == 2 && u8::from_str_radix(p, 16).is_ok())
}

pub fn is_valid_json_key(key: &str) -> bool {
    if key.trim().is_empty() {
        return false;
    }
    let parts: Vec<&str> = key.split('.').collect();
    if parts.is_empty() {
        return false;
    }
    parts.iter().all(|seg| {
        !seg.is_empty()
            && seg.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
            && seg.chars().next().is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
    })
}

pub fn validate_data_logic_node(node: &FlowNode, diagnostics: &mut Vec<ValidationDiagnostic>) {
    match node.node_type.as_str() {
        "json_extract" => {
            match &node.data.json_key {
                None => {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: "JSON key path cannot be empty.".into(),
                        suggestion: Some("Provide a valid JSON key path like 'speed' or 'telemetry.temp'.".into()),
                    });
                }
                Some(key) => {
                    let trimmed = key.trim();
                    if trimmed.is_empty() {
                        diagnostics.push(ValidationDiagnostic {
                            severity: "ERROR".into(),
                            node_id: Some(node.id.clone()),
                            pin: None,
                            message: "JSON key path cannot be empty.".into(),
                            suggestion: Some("Provide a valid JSON key path like 'speed' or 'telemetry.temp'.".into()),
                        });
                    } else if !is_valid_json_key(trimmed) {
                        diagnostics.push(ValidationDiagnostic {
                            severity: "ERROR".into(),
                            node_id: Some(node.id.clone()),
                            pin: None,
                            message: format!("Invalid JSON key path '{trimmed}'. Must be alphanumeric dot-separated identifiers."),
                            suggestion: Some("Use valid identifier notation (e.g. 'speed' or 'sensors.temp').".into()),
                        });
                    }
                }
            }
        }
        "math_map" => {
            let in_min = node.data.in_min.unwrap_or(0.0);
            let in_max = node.data.in_max.unwrap_or(100.0);
            if (in_max - in_min).abs() < f64::EPSILON {
                diagnostics.push(ValidationDiagnostic {
                    severity: "ERROR".into(),
                    node_id: Some(node.id.clone()),
                    pin: None,
                    message: format!("Math map input range has zero span (inMin == inMax == {in_min}). Division by zero error."),
                    suggestion: Some("Ensure inMin and inMax are distinct values (e.g. 0 and 100).".into()),
                });
            } else if in_min > in_max {
                diagnostics.push(ValidationDiagnostic {
                    severity: "WARNING".into(),
                    node_id: Some(node.id.clone()),
                    pin: None,
                    message: format!("Math map inMin ({in_min}) is greater than inMax ({in_max}). Input scale is inverted."),
                    suggestion: Some("Confirm that an inverted transfer curve is intentional.".into()),
                });
            }
        }
        "threshold" => {
            let valid_operators = [">", "<", ">=", "<=", "==", "!="];
            if let Some(ref op) = node.data.operator {
                if !valid_operators.contains(&op.as_str()) {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: format!("Invalid comparator operator '{op}'."),
                        suggestion: Some("Choose a valid operator: '>', '<', '>=', '<=', '==', '!='.".into()),
                    });
                }
            }
        }
        _ => {}
    }
}

pub fn validate_peripheral_node(
    node: &FlowNode,
    target_id: &str,
    diagnostics: &mut Vec<ValidationDiagnostic>,
) {
    match node.node_type.as_str() {
        "web_server" => {
            if let Some(0) = node.data.web_port {
                diagnostics.push(ValidationDiagnostic {
                    severity: "ERROR".into(),
                    node_id: Some(node.id.clone()),
                    pin: None,
                    message: "Port 0 is reserved and invalid for HTTP Web Server.".into(),
                    suggestion: Some("Set port to 80 (standard HTTP) or 8080/8000.".into()),
                });
            }
        }
        "mqtt_pub" | "mqtt_sub" => {
            validate_mqtt_node(node, diagnostics);
        }
        "pwm_out" => {
            if target_id == "esp8266" {
                return;
            }
            let res = node.data.resolution.unwrap_or(8);
            if res == 0 || res > 16 {
                diagnostics.push(ValidationDiagnostic {
                    severity: "ERROR".into(),
                    node_id: Some(node.id.clone()),
                    pin: node.data.pin,
                    message: format!("PWM resolution {res}-bit is invalid. Must be 1-16 bits."),
                    suggestion: Some("Set resolution between 8 and 16 bits.".into()),
                });
            }
            let freq = node.data.frequency.unwrap_or(5000);
            let max_freq = 80_000_000u64 / (1u64 << (res.min(16) as u64));
            if freq == 0 || (freq as u64) > max_freq {
                diagnostics.push(ValidationDiagnostic {
                    severity: "ERROR".into(),
                    node_id: Some(node.id.clone()),
                    pin: node.data.pin,
                    message: format!("PWM frequency {freq}Hz is out of bounds for {res}-bit (max {max_freq}Hz)."),
                    suggestion: Some("Adjust frequency or resolution within hardware bounds.".into()),
                });
            }
        }
        "custom_code" => {
            if let Some(ref code) = node.data.code_snippet {
                if code.trim().is_empty() {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: "Custom logic code snippet is empty.".into(),
                        suggestion: Some("Add C++ logic returning a value.".into()),
                    });
                } else {
                    if code.contains("#include") || code.contains("system(") || code.contains("fork(") {
                        diagnostics.push(ValidationDiagnostic {
                            severity: "ERROR".into(),
                            node_id: Some(node.id.clone()),
                            pin: None,
                            message: "Custom logic contains prohibited system directive or call.".into(),
                            suggestion: Some("Remove system calls or #include directives.".into()),
                        });
                    }
                    let (mut b, mut p) = (0i32, 0i32);
                    for ch in code.chars() {
                        match ch { '{' => b += 1, '}' => b -= 1, '(' => p += 1, ')' => p -= 1, _ => {} }
                        if b < 0 || p < 0 { break; }
                    }
                    if b != 0 || p != 0 {
                        diagnostics.push(ValidationDiagnostic {
                            severity: "ERROR".into(),
                            node_id: Some(node.id.clone()),
                            pin: None,
                            message: "Custom logic has unbalanced braces or parentheses.".into(),
                            suggestion: Some("Check matching '{ }' and '( )'.".into()),
                        });
                    }
                    if !code.contains("return") {
                        diagnostics.push(ValidationDiagnostic {
                            severity: "WARNING".into(),
                            node_id: Some(node.id.clone()),
                            pin: None,
                            message: "Custom logic is missing a return statement.".into(),
                            suggestion: Some("Ensure code returns a value.".into()),
                        });
                    }
                }
            }
        }
        "esp_now" => {
            if let Some(ref mac) = node.data.peer_mac {
                if !is_valid_mac(mac) {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: format!("Invalid ESP-NOW peer MAC address '{mac}'."),
                        suggestion: Some("Format as 6 hex pairs: '24:6F:28:B2:1A:C0'.".into()),
                    });
                }
            }
            if let Some(ch) = node.data.channel {
                if ch == 0 || ch > 14 {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: format!("Invalid 2.4GHz RF channel {ch}. Channels must be 1-14."),
                        suggestion: Some("Set channel between 1 and 14.".into()),
                    });
                }
            }
        }
        "deep_sleep" => {
            // Per-chip deep-sleep wake pin validation is handled by `validator_esp_rules`.
            let _ = target_id;
        }
        _ => {}
    }
}

pub fn validate_mqtt_node(node: &FlowNode, diagnostics: &mut Vec<ValidationDiagnostic>) {
    // Port validation (1..=65535, reject port 0)
    if let Some(0) = node.data.port {
        diagnostics.push(ValidationDiagnostic {
            severity: "ERROR".into(),
            node_id: Some(node.id.clone()),
            pin: None,
            message: "MQTT port 0 is reserved and invalid. Valid port range is 1-65535 (default 1883 for plaintext, 8883 for TLS).".into(),
            suggestion: Some("Set port to 1883 or 8883.".into()),
        });
    }

    // Password without username constraint
    if let Some(ref pass) = node.data.mqtt_password {
        if !pass.trim().is_empty() {
            let has_user = node.data.mqtt_username.as_ref().map(|u| !u.trim().is_empty()).unwrap_or(false);
            if !has_user {
                diagnostics.push(ValidationDiagnostic {
                    severity: "ERROR".into(),
                    node_id: Some(node.id.clone()),
                    pin: None,
                    message: "MQTT authentication password is provided without a username. Standard MQTT brokers require a username when password authentication is enabled.".into(),
                    suggestion: Some("Provide a valid username or clear the password field.".into()),
                });
            }
        }
    }

    // Empty topic constraint
    if let Some(ref t) = node.data.topic {
        if t.trim().is_empty() {
            let role = if node.node_type == "mqtt_pub" { "Publisher" } else { "Subscriber" };
            diagnostics.push(ValidationDiagnostic {
                severity: "ERROR".into(),
                node_id: Some(node.id.clone()),
                pin: None,
                message: format!("MQTT {role} topic cannot be empty."),
                suggestion: Some("Provide a valid topic like 'factory/fan/speed'.".into()),
            });
        }
    }

    // Client ID length warning (> 64 chars)
    if let Some(ref cid) = node.data.client_id {
        if cid.trim().len() > 64 {
            diagnostics.push(ValidationDiagnostic {
                severity: "WARNING".into(),
                node_id: Some(node.id.clone()),
                pin: None,
                message: "MQTT Client ID exceeds recommended maximum length (64 characters).".into(),
                suggestion: Some("Use a shorter Client ID to avoid broker disconnection.".into()),
            });
        }
    }
}

