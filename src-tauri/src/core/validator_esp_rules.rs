use super::graph::FlowNode;
use super::validator::ValidationDiagnostic;
use crate::targets::{get_esp_hardware_spec, EspHardwareSpec, SleepWakeKind, TargetDefinition};

fn err(diag: &mut Vec<ValidationDiagnostic>, id: Option<&str>, pin: Option<u32>, msg: String, sugg: String) {
    diag.push(ValidationDiagnostic {
        severity: "ERROR".into(),
        node_id: id.map(str::to_string),
        pin,
        message: msg,
        suggestion: Some(sugg),
    });
}

fn warn(diag: &mut Vec<ValidationDiagnostic>, id: Option<&str>, pin: Option<u32>, msg: String, sugg: String) {
    diag.push(ValidationDiagnostic {
        severity: "WARNING".into(),
        node_id: id.map(str::to_string),
        pin,
        message: msg,
        suggestion: Some(sugg),
    });
}

/// Collects every distinct GPIO pin referenced by any pin field on a node.
pub fn collect_node_pins(node: &FlowNode) -> Vec<u32> {
    let mut pins = Vec::new();
    for p in [
        node.data.pin,
        node.data.adc_pin,
        node.data.i2c_sda,
        node.data.i2c_scl,
        node.data.rx_pin,
        node.data.tx_pin,
        node.data.de_pin,
        node.data.spi_cs_pin,
        node.data.spi_clk_pin,
        node.data.spi_mosi_pin,
        node.data.spi_miso_pin,
        node.data.reset_pin,
        node.data.irq_pin,
        node.data.wake_pin,
    ]
    .into_iter()
    .flatten()
    {
        if !pins.contains(&p) {
            pins.push(p);
        }
    }
    pins
}

/// Validates Espressif chip-specific per-node rules driven by `EspHardwareSpec`,
/// plus Wi-Fi capability guards for `web_server` and `esp_now`.
pub fn validate_esp_node_rules(
    node: &FlowNode,
    target: &TargetDefinition,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    if matches!(node.node_type.as_str(), "web_server" | "esp_now")
        && !target.supported_capabilities.iter().any(|c| c == "wifi")
    {
        let label = if node.node_type == "web_server" { "Web Server" } else { "ESP-NOW" };
        err(
            diag,
            Some(&node.id),
            None,
            format!("Target '{}' does not support Wi-Fi required for {label}.", target.id),
            "Select a Wi-Fi-capable Espressif board.".into(),
        );
    }

    let Some(spec) = get_esp_hardware_spec(&target.id) else {
        return;
    };

    validate_reserved_pins(node, spec, diag);

    match node.node_type.as_str() {
        "deep_sleep" => validate_deep_sleep_wake(node, spec, diag),
        "modbus_rtu" => validate_modbus_serial(node, target, spec, diag),
        "uart_node" => validate_uart_pins_and_port(node, target, spec, diag),
        _ => {}
    }
}

fn validate_reserved_pins(
    node: &FlowNode,
    spec: &EspHardwareSpec,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    for p in collect_node_pins(node) {
        if spec.forbidden_flash_pins.contains(&p) {
            err(
                diag,
                Some(&node.id),
                Some(p),
                format!(
                    "Pin {p} is reserved for internal SPI flash on {} and cannot be used.",
                    spec.display_name
                ),
                format!("Choose a safe GPIO pin (e.g. {}).", spec.safe_gpio_hint),
            );
            continue;
        }
        if spec.usb_pins.contains(&p) {
            warn(
                diag,
                Some(&node.id),
                Some(p),
                format!(
                    "Pin {p} is shared with native USB Serial/JTAG (D+/D-) on {}.",
                    spec.display_name
                ),
                format!(
                    "Reassigning USB pins disables native USB serial monitoring and flashing. Prefer {}.",
                    spec.safe_gpio_hint
                ),
            );
        }
        if spec.id == "esp32s3" && spec.psram_warn_pins.contains(&p) {
            warn(
                diag,
                Some(&node.id),
                Some(p),
                format!(
                    "Pin {p} is reserved for Octal PSRAM on {} N8R8/N16R8 modules.",
                    spec.display_name
                ),
                format!(
                    "Avoid GPIO33-37 on Octal PSRAM boards; prefer {}.",
                    spec.safe_gpio_hint
                ),
            );
        }
    }
}

fn validate_deep_sleep_wake(
    node: &FlowNode,
    spec: &EspHardwareSpec,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    let Some(wake_pin) = node.data.wake_pin else {
        return;
    };
    if spec.forbidden_flash_pins.contains(&wake_pin) {
        return;
    }
    match spec.sleep_wake_kind {
        SleepWakeKind::Ext0 => {
            if !spec.wake_pins.contains(&wake_pin) {
                let sugg = if spec.id == "esp32" {
                    "Use RTC pins: GPIO 0, 2, 4, 12-15, 25-27, 32-39.".to_string()
                } else {
                    format!("Use RTC wake pins GPIO 0-21 on {}.", spec.display_name)
                };
                err(
                    diag,
                    Some(&node.id),
                    Some(wake_pin),
                    format!("Pin {wake_pin} is not an RTC-capable GPIO on {}.", spec.display_name),
                    sugg,
                );
            }
        }
        SleepWakeKind::GpioWakeup => {
            if !spec.wake_pins.contains(&wake_pin) {
                let max_wake = spec.wake_pins.last().copied().unwrap_or(0);
                err(
                    diag,
                    Some(&node.id),
                    Some(wake_pin),
                    format!(
                        "Pin {wake_pin} does not support deep-sleep GPIO wakeup on {} (allowed: GPIO 0-{max_wake}).",
                        spec.display_name
                    ),
                    format!(
                        "Select GPIO 0-{max_wake} for deep-sleep gpio_wakeup on {}.",
                        spec.display_name
                    ),
                );
            }
        }
        SleepWakeKind::Gpio16Rst => {
            err(
                diag,
                Some(&node.id),
                Some(wake_pin),
                format!(
                    "Arbitrary external wake pin {wake_pin} is not supported on {}.",
                    spec.display_name
                ),
                "Use timer deep sleep with GPIO16 (D0) wired to RST.".into(),
            );
        }
    }
}

fn validate_uart_pins_and_port(
    node: &FlowNode,
    target: &TargetDefinition,
    spec: &EspHardwareSpec,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    if let (Some(port), Some(max_port)) = (node.data.uart_port, spec.max_hw_uart_port) {
        if port >= 1 && port > max_port {
            err(
                diag,
                Some(&node.id),
                None,
                format!(
                    "UART port {port} (Serial{port}) is not available on {}. Only hardware UART port 1 (Serial1) is available.",
                    spec.display_name
                ),
                "Select UART port 1 (Serial1).".into(),
            );
        }
    }
    validate_serial_pin_pair(node, target, spec, "UART", diag);
}

fn validate_modbus_serial(
    node: &FlowNode,
    target: &TargetDefinition,
    spec: &EspHardwareSpec,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    if let (Some(port), Some(max_port)) = (node.data.uart_port, spec.max_hw_uart_port) {
        if port >= 1 && port > max_port {
            err(
                diag,
                Some(&node.id),
                None,
                format!(
                    "Modbus RTU UART port {port} is unavailable on {}. Use Serial1 (port 1).",
                    spec.display_name
                ),
                "Configure Modbus RTU to use Serial1.".into(),
            );
        }
    }
    validate_serial_pin_pair(node, target, spec, "Modbus RTU", diag);
}

fn validate_serial_pin_pair(
    node: &FlowNode,
    target: &TargetDefinition,
    spec: &EspHardwareSpec,
    label: &str,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    if let (Some(rx), Some(tx)) = (node.data.rx_pin, node.data.tx_pin) {
        if label != "UART" && rx == tx {
            err(
                diag,
                Some(&node.id),
                Some(rx),
                format!("{label} RX and TX cannot be assigned to the same pin ({rx})."),
                "Assign RX and TX to distinct GPIO pins.".into(),
            );
        }
    }
    for (opt_pin, role, require_output) in [
        (node.data.rx_pin, "RX", false),
        (node.data.tx_pin, "TX", true),
    ] {
        let Some(p) = opt_pin else { continue };
        if spec.forbidden_flash_pins.contains(&p) {
            continue;
        }
        match target.pins.iter().find(|pd| pd.number == p) {
            None => err(
                diag,
                Some(&node.id),
                Some(p),
                format!("{label} {role} pin {p} does not exist on target '{}'.", target.name),
                format!("Select a valid GPIO pin (e.g. {}).", spec.safe_gpio_hint),
            ),
            Some(pd) if require_output && label != "UART" && pd.is_input_only => err(
                diag,
                Some(&node.id),
                Some(p),
                format!("{label} TX pin {p} ({}) is input-only and cannot transmit serial data.", pd.name),
                format!("Assign TX to an output-capable GPIO (e.g. {}).", spec.safe_gpio_hint),
            ),
            _ => {}
        }
    }
}

/// Validates graph-wide Espressif hardware limits across all flattened nodes (including subflows).
pub fn validate_esp_graph_rules(
    all_nodes: &[&FlowNode],
    target: &TargetDefinition,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    let Some(spec) = get_esp_hardware_spec(&target.id) else {
        return;
    };

    if let Some(max_ch) = spec.ledc_max_channels {
        let pwm_nodes: Vec<&&FlowNode> = all_nodes
            .iter()
            .filter(|n| matches!(n.node_type.as_str(), "pwm_out" | "pwm"))
            .collect();

        if pwm_nodes.len() > max_ch {
            err(
                diag,
                pwm_nodes.last().map(|n| n.id.as_str()),
                None,
                format!(
                    "{} supports at most {max_ch} hardware LEDC PWM channels, but the flow defines {} PWM nodes.",
                    spec.display_name,
                    pwm_nodes.len()
                ),
                format!("Reduce PWM actuator nodes to {max_ch} or fewer for {}.", spec.display_name),
            );
        }

        for node in pwm_nodes {
            if let Some(ch) = node.data.pwm_channel {
                if (ch as usize) >= max_ch {
                    err(
                        diag,
                        Some(&node.id),
                        node.data.pin,
                        format!(
                            "PWM LEDC channel {ch} exceeds maximum channel index {} on {}.",
                            max_ch - 1,
                            spec.display_name
                        ),
                        format!("Select a PWM channel in range 0..={}.", max_ch - 1),
                    );
                }
            }
        }
    }
}
