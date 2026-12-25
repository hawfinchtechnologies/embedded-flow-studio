use super::graph::{FlowGraph, FlowNode};
use super::validator::ValidationDiagnostic;
use super::validator_rules::collect_all_nodes;
use crate::targets::{get_esp_hardware_spec, TargetDefinition};

fn err(diag: &mut Vec<ValidationDiagnostic>, id: &str, pin: Option<u32>, msg: String, sugg: &str) {
    diag.push(ValidationDiagnostic {
        severity: "ERROR".into(),
        node_id: Some(id.to_string()),
        pin,
        message: msg,
        suggestion: Some(sugg.into()),
    });
}

fn warn(diag: &mut Vec<ValidationDiagnostic>, id: &str, pin: Option<u32>, msg: String, sugg: &str) {
    diag.push(ValidationDiagnostic {
        severity: "WARNING".into(),
        node_id: Some(id.to_string()),
        pin,
        message: msg,
        suggestion: Some(sugg.into()),
    });
}

pub fn validate_industrial_node(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    match node.node_type.as_str() {
        "modbus_rtu" => validate_modbus_rtu(node, target, diag),
        "lora_p2p" => validate_lora_p2p(node, target, diag),
        "ota_update" => validate_ota_update(node, target, diag),
        "mqtt_tls" => validate_mqtt_tls(node, target, diag),
        _ => {}
    }
}

fn validate_modbus_rtu(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "rs485_modbus") {
        err(diag, &node.id, None, format!("Target '{}' does not support RS485 Modbus.", target.id), "Select a target with RS485 Modbus capability.");
    }
    if let Some(slave_id) = node.data.slave_id {
        if !(1..=247).contains(&slave_id) {
            err(diag, &node.id, None, format!("Modbus slave ID '{}' is out of valid range (1..247).", slave_id), "Set slave ID between 1 and 247.");
        }
    } else {
        err(diag, &node.id, None, "Modbus slave ID is required.".into(), "Specify a slave ID (1..247).");
    }
    if let Some(fc) = node.data.function_code {
        if fc != 3 && fc != 6 {
            err(diag, &node.id, None, format!("Modbus function code '{}' is unsupported. Only FC03 (Read) and FC06 (Write) are supported.", fc), "Select FC03 or FC06.");
        }
    }
    if let Some(de) = node.data.de_pin {
        if !get_esp_hardware_spec(&target.id).is_some_and(|s| s.forbidden_flash_pins.contains(&de)) {
            if let Some(pin_def) = target.pins.iter().find(|p| p.number == de) {
                if pin_def.is_input_only {
                    err(diag, &node.id, Some(de), format!("Modbus DE pin {} ({}) is input-only and cannot drive RS485 transceiver direction.", de, pin_def.name), "Assign DE to a bidirectional GPIO pin.");
                }
            } else {
                err(diag, &node.id, Some(de), format!("Modbus DE pin {} does not exist on target '{}'.", de, target.name), "Select a valid GPIO pin.");
            }
        }
    }
    if let Some(ms) = node.data.poll_interval_ms {
        if ms < 50 {
            err(diag, &node.id, None, format!("Modbus poll interval of {}ms is too fast. Minimum is 50ms for RS485 half-duplex turnaround.", ms), "Increase poll interval to at least 50ms.");
        } else if ms < 100 {
            warn(diag, &node.id, None, format!("Modbus poll interval of {}ms may cause bus contention on slower baud rates.", ms), "Consider 100ms or higher for multi-drop networks.");
        }
    }
}

fn validate_lora_p2p(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    let has_rf = target.supported_capabilities.iter().any(|c| c == "rf_sub1ghz" || c == "spi");
    if !has_rf {
        err(diag, &node.id, None, format!("Target '{}' does not support Sub-1GHz RF or SPI transceiver.", target.id), "Select a target with SPI/RF capabilities.");
    }
    if let Some(freq) = node.data.frequency_mhz {
        if !(410.0..=930.0).contains(&freq) {
            err(diag, &node.id, None, format!("LoRa frequency {:.1} MHz is out of legal Sub-1GHz range (410.0 to 930.0 MHz).", freq), "Configure frequency to a legal ISM band (e.g. 433, 868, or 915 MHz).");
        }
    }
    if let Some(sf) = node.data.spreading_factor {
        if !(7..=12).contains(&sf) {
            err(diag, &node.id, None, format!("LoRa spreading factor SF{} is out of range. Valid range is SF7 to SF12.", sf), "Set spreading factor between 7 and 12.");
        }
    }
    if let Some(bw) = node.data.bandwidth_khz {
        let valid_bw = (bw - 125.0).abs() < 0.1 || (bw - 250.0).abs() < 0.1 || (bw - 500.0).abs() < 0.1;
        if !valid_bw {
            err(diag, &node.id, None, format!("LoRa bandwidth {:.1} kHz is invalid. Supported values are 125.0, 250.0, or 500.0 kHz.", bw), "Select 125, 250, or 500 kHz.");
        }
    }
    if let Some(cr) = node.data.coding_rate {
        if !(5..=8).contains(&cr) {
            err(diag, &node.id, None, format!("LoRa coding rate 4/{} is invalid. Valid range is 4/5 to 4/8 (5..8).", cr), "Set coding rate between 5 and 8.");
        }
    }
    if let Some(tx_pwr) = node.data.tx_power_dbm {
        if !(2..=20).contains(&tx_pwr) {
            err(diag, &node.id, None, format!("LoRa Tx power {} dBm is out of range (2 to 20 dBm).", tx_pwr), "Configure Tx power between 2 and 20 dBm.");
        }
    }
    let (cs, rst, irq) = (node.data.spi_cs_pin, node.data.reset_pin, node.data.irq_pin);
    if let (Some(c), Some(r), Some(i)) = (cs, rst, irq) {
        if c == r || c == i || r == i {
            err(diag, &node.id, None, "LoRa SPI pins conflict: CS, RST, and IRQ must each be assigned to distinct GPIO pins.".into(), "Assign distinct GPIO pins for CS, RST, and IRQ.");
        }
    }
    for (pin_opt, name, check_output) in [(cs, "CS", true), (rst, "RST", true), (irq, "IRQ", false)] {
        if let Some(p) = pin_opt {
            if get_esp_hardware_spec(&target.id).is_some_and(|s| s.forbidden_flash_pins.contains(&p)) {
                continue;
            }
            if let Some(pin_def) = target.pins.iter().find(|pd| pd.number == p) {
                if check_output && pin_def.is_input_only {
                    err(diag, &node.id, Some(p), format!("LoRa {} pin {} ({}) is input-only and cannot drive output line.", name, p, pin_def.name), "Assign to a bidirectional GPIO pin.");
                }
            } else {
                err(diag, &node.id, Some(p), format!("LoRa {} pin {} does not exist on target '{}'.", name, p, target.name), "Select a valid GPIO pin.");
            }
        }
    }
}

fn validate_ota_update(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "wifi") {
        err(diag, &node.id, None, format!("Target '{}' does not support Wi-Fi required for OTA updates.", target.id), "Select a target with Wi-Fi capability.");
    }
    if let Some(port) = node.data.ota_port {
        if !(1024..=65535).contains(&port) {
            err(diag, &node.id, None, format!("OTA port {} is out of valid range (1024 to 65535).", port), "Set port between 1024 and 65535 (default 3232).");
        }
    }
    match &node.data.ota_password {
        Some(pass) if !pass.trim().is_empty() => {}
        _ => err(diag, &node.id, None, "OTA flash authorization password cannot be empty for security.".into(), "Provide a secure OTA flash password."),
    }
    if node.data.ota_mode.as_deref() == Some("http_ota") {
        match &node.data.http_endpoint {
            Some(url) if url.starts_with("https://") && url.len() > 10 => {}
            Some(url) if url.starts_with("http://") && url.len() > 10 => {
                warn(
                    diag,
                    &node.id,
                    None,
                    "HTTP OTA uses unencrypted http:// transport, which is vulnerable to firmware tampering.".into(),
                    "Use an https:// firmware endpoint with verified TLS certificates for production devices.",
                );
            }
            _ => err(diag, &node.id, None, "HTTP OTA endpoint is invalid. Must start with http:// or https:// and point to a firmware image.".into(), "Specify a valid HTTP/HTTPS endpoint URL."),
        }
    }
}

fn validate_mqtt_tls(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "wifi") {
        err(diag, &node.id, None, format!("Target '{}' does not support Wi-Fi required for TLS MQTT.", target.id), "Select a target with Wi-Fi capability.");
    }
    match &node.data.broker {
        Some(b) if !b.trim().is_empty() => {}
        _ => err(diag, &node.id, None, "MQTT TLS broker address cannot be empty.".into(), "Specify broker hostname (e.g. your-iot-endpoint.amazonaws.com)."),
    }
    if let Some(port) = node.data.tls_port.or(node.data.port) {
        if !(1024..=65535).contains(&port) {
            err(diag, &node.id, None, format!("TLS MQTT port {} is out of valid range (1024..=65535).", port), "Set port between 1024 and 65535.");
        } else if port != 8883 {
            warn(diag, &node.id, None, format!("Standard MQTT TLS port is 8883 (configured: {}).", port), "Confirm broker TLS port.");
        }
    }
    match &node.data.ca_cert {
        Some(ca) if ca.contains("-----BEGIN CERTIFICATE-----") && ca.contains("-----END CERTIFICATE-----") => {}
        _ => err(diag, &node.id, None, "MQTT TLS requires a valid PEM-encoded Root CA certificate containing BEGIN/END CERTIFICATE markers.".into(), "Provide a PEM-encoded CA certificate."),
    }
    let has_client_cert = node.data.client_cert.as_ref().map(|c| !c.trim().is_empty()).unwrap_or(false);
    let has_client_key = node.data.client_key.as_ref().map(|k| !k.trim().is_empty()).unwrap_or(false);
    if has_client_cert && !has_client_key {
        err(diag, &node.id, None, "Mutual TLS requires a matching client private key when client certificate is provided.".into(), "Provide the corresponding private key.");
    } else if has_client_key && !has_client_cert {
        err(diag, &node.id, None, "Mutual TLS requires a client certificate when private key is provided.".into(), "Provide the corresponding client certificate.");
    }
    if let Some(ref key) = node.data.client_key {
        if !key.trim().is_empty() && (!key.contains("-----BEGIN") || !key.contains("PRIVATE KEY-----")) {
            err(diag, &node.id, None, "Client private key must be a valid PEM-encoded private key containing BEGIN ... PRIVATE KEY markers.".into(), "Provide a valid PEM private key.");
        }
    }
    if let Some(ref pass) = node.data.mqtt_password {
        if !pass.trim().is_empty() {
            let has_user = node.data.mqtt_username.as_ref().map(|u| !u.trim().is_empty()).unwrap_or(false);
            if !has_user {
                err(diag, &node.id, None, "MQTT authentication password is provided without a username. Standard MQTT brokers require a username when password authentication is enabled.".into(), "Provide a valid username or clear the password field.");
            }
        }
    }
    if let Some(ref cid) = node.data.client_id {
        if cid.trim().len() > 64 {
            warn(diag, &node.id, None, "MQTT Client ID exceeds recommended maximum length (64 characters).".into(), "Use a shorter Client ID to avoid broker disconnection.");
        }
    }
}

pub fn validate_industrial_graph_rules(graph: &FlowGraph, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    let all_nodes = collect_all_nodes(&graph.nodes);
    let has_wifi = all_nodes.iter().any(|n| n.node_type == "wifi");
    let has_ota = all_nodes.iter().any(|n| n.node_type == "ota_update");
    let has_mqtt_tls = all_nodes.iter().any(|n| n.node_type == "mqtt_tls");

    if has_ota && !has_wifi {
        diag.push(ValidationDiagnostic {
            severity: "ERROR".into(),
            node_id: None,
            pin: None,
            message: "OTA Update requires a Wi-Fi Station node for network connectivity.".into(),
            suggestion: Some("Add a Wi-Fi Station node to provide IP network connectivity for OTA.".into()),
        });
    }

    if has_mqtt_tls && !has_wifi {
        diag.push(ValidationDiagnostic {
            severity: "ERROR".into(),
            node_id: None,
            pin: None,
            message: "Enterprise TLS MQTT requires a Wi-Fi Station node for network connectivity.".into(),
            suggestion: Some("Add a Wi-Fi Station node to connect to the TLS MQTT broker.".into()),
        });
    }

    if target.id == "rp2040" {
        for node in all_nodes {
            if node.node_type == "adc_in" || node.node_type == "adc" {
                if let Some(pin) = node.data.pin.or(node.data.adc_pin) {
                    if !(26..=28).contains(&pin) {
                        err(diag, &node.id, Some(pin), format!("Pin GP{} does not support ADC on target 'rp2040'. ADC is available only on GP26, GP27, and GP28.", pin), "Assign ADC to GP26, GP27, or GP28.");
                    }
                }
            }
            if node.node_type == "deep_sleep" {
                warn(diag, &node.id, None, "RP2040 deep sleep is not supported in the standard Arduino runtime.".into(), "Use standard sleep or external watchdog timer on RP2040.");
            }
        }
    }
}
