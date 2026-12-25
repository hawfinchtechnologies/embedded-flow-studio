use super::graph::FlowNode;
use super::validator::ValidationDiagnostic;
use crate::targets::{get_esp_hardware_spec, TargetDefinition};

pub fn is_valid_uuid(uuid: &str) -> bool {
    let s = uuid.trim().strip_prefix("0x").unwrap_or(uuid.trim());
    let hex_only: String = s.chars().filter(|c| *c != '-').collect();
    if hex_only.is_empty() || !hex_only.chars().all(|c| c.is_ascii_hexdigit()) {
        return false;
    }
    match hex_only.len() {
        4 => true,
        32 => !s.contains('-') || {
            let p: Vec<&str> = s.split('-').collect();
            p.len() == 5 && p[0].len() == 8 && p[1].len() == 4 && p[2].len() == 4 && p[3].len() == 4 && p[4].len() == 12
        },
        _ => false,
    }
}

pub fn validate_protocol_node(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    match node.node_type.as_str() {
        "i2c_sensor" => validate_i2c_sensor(node, target, diag),
        "oled_display" => validate_oled_display(node, target, diag),
        "uart_node" => validate_uart_node(node, target, diag),
        "ble_notify" => validate_ble_notify(node, target, diag),
        _ => {}
    }
}

fn err(diag: &mut Vec<ValidationDiagnostic>, id: &str, pin: Option<u32>, msg: String, sugg: &str) {
    diag.push(ValidationDiagnostic {
        severity: "ERROR".into(),
        node_id: Some(id.to_string()),
        pin,
        message: msg,
        suggestion: Some(sugg.into()),
    });
}

fn validate_i2c_sensor(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "i2c") {
        err(diag, &node.id, None, format!("Target '{}' does not support I2C peripheral.", target.id), "Select a target with I2C support.");
    }
    if let (Some(sda), Some(scl)) = (node.data.i2c_sda, node.data.i2c_scl) {
        if sda == scl {
            err(diag, &node.id, Some(sda), "I2C SDA and SCL cannot be assigned to the same pin.".into(), "Assign SDA and SCL to different pins.");
        }
        for (pin, name) in [(sda, "SDA"), (scl, "SCL")] {
            if get_esp_hardware_spec(&target.id).is_some_and(|s| s.forbidden_flash_pins.contains(&pin)) {
                continue;
            }
            if let Some(pin_def) = target.pins.iter().find(|p| p.number == pin) {
                if pin_def.is_input_only {
                    err(diag, &node.id, Some(pin), format!("I2C {} pin {} ({}) is input-only and cannot drive bidirectional I2C bus.", name, pin, pin_def.name), "Use bidirectional pins for I2C.");
                }
            } else {
                err(diag, &node.id, Some(pin), format!("I2C {} pin {} does not exist on target '{}'.", name, pin, target.name), "Select a valid GPIO pin.");
            }
        }
    }
    if let Some(addr) = node.data.i2c_addr {
        if !(0x08..=0x77).contains(&addr) {
            err(diag, &node.id, None, format!("Invalid I2C address '0x{:02X}'. Valid 7-bit range is 0x08 to 0x77.", addr), "Specify a standard 7-bit I2C address.");
        }
    }
    if let Some(ms) = node.data.poll_interval_ms {
        if ms < 10 {
            err(diag, &node.id, None, format!("I2C poll interval of {}ms is too fast. Minimum is 10ms.", ms), "Increase poll interval to at least 10ms.");
        } else if ms < 20 {
            diag.push(ValidationDiagnostic {
                severity: "WARNING".into(),
                node_id: Some(node.id.clone()),
                pin: None,
                message: format!("I2C poll interval of {}ms may cause conversion timing issues.", ms),
                suggestion: Some("Consider 50ms-1000ms for stable analog acquisition.".into()),
            });
        }
    }
}

fn validate_oled_display(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "i2c") {
        err(diag, &node.id, None, format!("Target '{}' does not support I2C for OLED display.", target.id), "Select a target with I2C support.");
    }
    if let Some(addr) = node.data.i2c_addr {
        if addr != 0x3C && addr != 0x3D {
            err(diag, &node.id, None, format!("Invalid OLED I2C address '0x{:02X}'. SSD1306 displays only support 0x3C or 0x3D.", addr), "Change display I2C address to 0x3C or 0x3D.");
        }
    }
    if let Some(ref title) = node.data.display_title {
        if title.len() > 24 {
            err(diag, &node.id, None, format!("Display title '{}' exceeds maximum 24 characters limit (got {}).", title, title.len()), "Shorten display title to avoid screen clipping.");
        }
    }
}

fn validate_uart_node(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "uart_rs232") {
        err(diag, &node.id, None, format!("Target '{}' does not support hardware UART peripheral.", target.id), "Choose target supporting UART.");
    }
    if target.id != "esp8266" {
        if let Some(port) = node.data.uart_port {
            if !(1..=2).contains(&port) {
                err(diag, &node.id, None, format!("UART port {} is invalid. Port must be 1 or 2 (port 0 reserved for flashing).", port), "Select hardware UART port 1 or 2.");
            }
        }
    }
    if let (Some(rx), Some(tx)) = (node.data.rx_pin, node.data.tx_pin) {
        if rx == tx {
            err(diag, &node.id, Some(rx), "UART RX and TX cannot be assigned to the same pin.".into(), "Assign RX and TX to separate pins.");
        }
    }
    if let Some(tx) = node.data.tx_pin {
        if let Some(tx_def) = target.pins.iter().find(|p| p.number == tx) {
            if tx_def.is_input_only {
                err(diag, &node.id, Some(tx), format!("UART TX pin {} ({}) is input-only and cannot transmit serial data.", tx, tx_def.name), "Assign TX to output-capable pin.");
            }
        }
    }
    if let Some(baud) = node.data.baud_rate {
        if baud == 0 {
            err(diag, &node.id, None, "UART baud rate must be greater than 0.".into(), "Select a standard baud rate such as 115200.");
        } else if baud > 2_000_000 {
            err(diag, &node.id, None, format!("UART baud rate {} exceeds hardware maximum limit of 2,000,000 baud.", baud), "Reduce baud rate to 2000000 or lower.");
        }
    }
}

fn validate_ble_notify(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "bluetooth_ble") {
        err(diag, &node.id, None, format!("Target '{}' does not support Bluetooth Low Energy (BLE).", target.id), "Switch target to ESP32 or BLE-capable board.");
    }
    if let Some(ref name) = node.data.device_name {
        if name.trim().is_empty() {
            err(diag, &node.id, None, "BLE device name cannot be empty.".into(), "Provide a non-empty BLE advertised name.");
        } else if name.len() > 29 {
            err(diag, &node.id, None, format!("BLE device name '{}' exceeds 29 bytes limit (got {}).", name, name.len()), "Shorten device name to fit BLE advertising limit.");
        }
    }
    let mut valid_s = false;
    let mut valid_c = false;
    if let Some(ref s) = node.data.service_uuid {
        if !is_valid_uuid(s) {
            err(diag, &node.id, None, format!("Invalid BLE Service UUID '{}'. Must be a 16-bit or 128-bit hex UUID.", s), "Provide standard UUID (e.g. '180D' or 128-bit).");
        } else { valid_s = true; }
    }
    if let Some(ref c) = node.data.char_uuid {
        if !is_valid_uuid(c) {
            err(diag, &node.id, None, format!("Invalid BLE Characteristic UUID '{}'. Must be a 16-bit or 128-bit hex UUID.", c), "Provide standard UUID (e.g. '2A37' or 128-bit).");
        } else { valid_c = true; }
    }
    if valid_s && valid_c {
        if let (Some(s), Some(c)) = (&node.data.service_uuid, &node.data.char_uuid) {
            if s.trim().to_lowercase().replace('-', "") == c.trim().to_lowercase().replace('-', "") {
                err(diag, &node.id, None, "Service UUID and Characteristic UUID must differ.".into(), "Assign distinct UUIDs.");
            }
        }
    }
}
