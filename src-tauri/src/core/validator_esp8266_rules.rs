use super::graph::FlowNode;
use super::validator::ValidationDiagnostic;
use crate::targets::TargetDefinition;

const ESP8266_A0_PIN: u32 = 17;
const ESP8266_WAKE_PIN: u32 = 16;
const ESP8266_HSPI_BUS_PINS: [u32; 3] = [12, 13, 14];
const ESP8266_MAX_SLEEP_SECONDS: u64 = 12_600;
const ESP8266_PWM_MIN_HZ: u32 = 100;
const ESP8266_PWM_MAX_HZ: u32 = 40_000;
const ESP8266_SOFT_SERIAL_SAFE_BAUD: u32 = 115_200;

fn err(diag: &mut Vec<ValidationDiagnostic>, id: Option<&str>, pin: Option<u32>, msg: String, sugg: &str) {
    diag.push(ValidationDiagnostic {
        severity: "ERROR".into(),
        node_id: id.map(str::to_string),
        pin,
        message: msg,
        suggestion: Some(sugg.into()),
    });
}

fn warn(diag: &mut Vec<ValidationDiagnostic>, id: Option<&str>, pin: Option<u32>, msg: String, sugg: &str) {
    diag.push(ValidationDiagnostic {
        severity: "WARNING".into(),
        node_id: id.map(str::to_string),
        pin,
        message: msg,
        suggestion: Some(sugg.into()),
    });
}

/// Validates ESP8266-specific hardware rules per node (including nodes inside subflows).
pub fn validate_esp8266_node_rules(
    node: &FlowNode,
    target: &TargetDefinition,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    if target.id != "esp8266" {
        return;
    }

    match node.node_type.as_str() {
        "gpio_in" => validate_gpio_in(node, diag),
        "pwm_out" | "pwm" => validate_pwm_out(node, diag),
        "deep_sleep" => validate_deep_sleep(node, diag),
        "uart_node" => validate_soft_serial(node, "UART", diag),
        "modbus_rtu" => validate_modbus_rtu_esp8266(node, diag),
        "lora_p2p" => validate_lora_esp8266(node, diag),
        "spi_device" => validate_spi_esp8266(node, diag),
        _ => {}
    }
}

fn validate_gpio_in(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    let Some(pin) = node.data.pin else { return };
    if pin == ESP8266_A0_PIN {
        err(
            diag,
            Some(&node.id),
            Some(pin),
            "Pin 17 (A0) is analog-only on ESP8266 and cannot be used as a digital GPIO input.".into(),
            "Assign digital input to a GPIO pin such as GPIO4 (D2), GPIO5 (D1), GPIO12 (D6), GPIO13 (D7), or GPIO14 (D5).",
        );
        return;
    }

    let pull = node.data.pull.as_deref().unwrap_or("none").to_lowercase();
    if pin <= 15 && pull == "down" {
        err(
            diag,
            Some(&node.id),
            Some(pin),
            format!("GPIO{pin} on ESP8266 does not support internal pull-down (INPUT_PULLDOWN)."),
            "Use pull 'up' (INPUT_PULLUP) or 'none' (INPUT) on GPIO0-15; only GPIO16 (D0) supports INPUT_PULLDOWN_16.",
        );
    } else if pin == ESP8266_WAKE_PIN && pull == "up" {
        err(
            diag,
            Some(&node.id),
            Some(pin),
            "GPIO16 (D0) on ESP8266 does not support internal pull-up (INPUT_PULLUP).".into(),
            "Use pull 'down' (INPUT_PULLDOWN_16) or 'none' (INPUT) on GPIO16, or move to GPIO4/5/12/13/14.",
        );
    }
}

fn validate_pwm_out(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    if let Some(pin) = node.data.pin {
        if pin == ESP8266_WAKE_PIN {
            err(
                diag,
                Some(&node.id),
                Some(pin),
                "GPIO16 (D0) does not support software PWM output on ESP8266.".into(),
                "Assign PWM output to GPIO4 (D2), GPIO5 (D1), GPIO12 (D6), GPIO13 (D7), or GPIO14 (D5).",
            );
        }
    }

    let res = node.data.resolution.unwrap_or(10);
    if !(4..=16).contains(&res) {
        err(
            diag,
            Some(&node.id),
            node.data.pin,
            format!("ESP8266 software PWM resolution {res}-bit is out of range (4-16 bits)."),
            "Set PWM resolution between 4 and 16 bits (e.g. 8 or 10 bits).",
        );
    }

    let freq = node.data.frequency.unwrap_or(1000);
    if !(ESP8266_PWM_MIN_HZ..=ESP8266_PWM_MAX_HZ).contains(&freq) {
        err(
            diag,
            Some(&node.id),
            node.data.pin,
            format!(
                "ESP8266 software PWM frequency {freq}Hz is out of range ({ESP8266_PWM_MIN_HZ}-{ESP8266_PWM_MAX_HZ} Hz)."
            ),
            "Set PWM frequency between 100 Hz and 40000 Hz (e.g. 1000 Hz).",
        );
    }
}

fn validate_deep_sleep(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    if let Some(secs) = node.data.sleep_seconds {
        if secs > ESP8266_MAX_SLEEP_SECONDS {
            warn(
                diag,
                Some(&node.id),
                None,
                format!(
                    "Deep sleep duration {secs}s exceeds ESP8266 ESP.deepSleepMax() (~{ESP8266_MAX_SLEEP_SECONDS}s / ~3.5 hours per cycle)."
                ),
                "Clamp sleep duration to <= 12600 seconds per wake cycle or chain multiple wake cycles.",
            );
        }
    }
}

fn validate_soft_serial(node: &FlowNode, label: &str, diag: &mut Vec<ValidationDiagnostic>) {
    if node.data.rx_pin == Some(ESP8266_A0_PIN) {
        err(
            diag,
            Some(&node.id),
            Some(ESP8266_A0_PIN),
            format!("{label} RX pin 17 (A0) is analog-only and cannot be used with SoftwareSerial on ESP8266."),
            "Assign SoftwareSerial RX to a digital GPIO such as GPIO12 (D6) or GPIO4 (D2).",
        );
    }
    if let Some(baud) = node.data.baud_rate {
        if baud > ESP8266_SOFT_SERIAL_SAFE_BAUD {
            warn(
                diag,
                Some(&node.id),
                None,
                format!(
                    "{label} SoftwareSerial baud rate {baud} exceeds recommended ESP8266 limit of {ESP8266_SOFT_SERIAL_SAFE_BAUD} baud."
                ),
                "Use 9600, 19200, 38400, 57600, or 115200 baud for reliable SoftwareSerial reception.",
            );
        }
    }
}

fn validate_modbus_rtu_esp8266(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    validate_soft_serial(node, "Modbus RTU", diag);
    if let Some(de) = node.data.de_pin {
        if node.data.rx_pin == Some(de) || node.data.tx_pin == Some(de) {
            err(
                diag,
                Some(&node.id),
                Some(de),
                format!("Modbus RTU DE pin {de} conflicts with SoftwareSerial RX/TX on the same node."),
                "Assign distinct GPIO pins for RX (e.g. 12), TX (e.g. 13), and DE (e.g. 4).",
            );
        }
    }
}

fn validate_lora_esp8266(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    if node.data.irq_pin == Some(ESP8266_WAKE_PIN) {
        err(
            diag,
            Some(&node.id),
            Some(ESP8266_WAKE_PIN),
            "LoRa IRQ cannot use GPIO16 (D0) on ESP8266 because GPIO16 does not support hardware interrupts.".into(),
            "Assign LoRa IRQ to GPIO4 (D2) or GPIO5 (D1).",
        );
    }
    if node.data.irq_pin == Some(ESP8266_A0_PIN) {
        err(
            diag,
            Some(&node.id),
            Some(ESP8266_A0_PIN),
            "LoRa IRQ cannot use A0 (17) on ESP8266 because A0 is analog-only.".into(),
            "Assign LoRa IRQ to GPIO4 (D2) or GPIO5 (D1).",
        );
    }
    for (pin_opt, role) in [
        (node.data.spi_cs_pin, "CS"),
        (node.data.reset_pin, "RST"),
        (node.data.irq_pin, "IRQ"),
    ] {
        if let Some(p) = pin_opt {
            if ESP8266_HSPI_BUS_PINS.contains(&p) {
                err(
                    diag,
                    Some(&node.id),
                    Some(p),
                    format!(
                        "LoRa {role} pin {p} collides with ESP8266 fixed hardware HSPI bus (MISO=12, MOSI=13, SCK=14)."
                    ),
                    "Use GPIO15 (D8), GPIO5 (D1), or GPIO4 (D2) for LoRa CS/RST/IRQ.",
                );
            }
        }
    }
}

fn validate_spi_esp8266(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    if let Some(cs) = node.data.spi_cs_pin {
        if ESP8266_HSPI_BUS_PINS.contains(&cs) {
            err(
                diag,
                Some(&node.id),
                Some(cs),
                format!(
                    "SPI CS pin {cs} collides with ESP8266 fixed hardware HSPI bus (MISO=12, MOSI=13, SCK=14)."
                ),
                "Use GPIO15 (D8), GPIO5 (D1), or GPIO4 (D2) as SPI Chip Select.",
            );
        }
    }
}

/// Validates graph-wide ESP8266 rules across all flattened nodes (including subflows).
pub fn validate_esp8266_graph_rules(
    all_nodes: &[&FlowNode],
    target: &TargetDefinition,
    diag: &mut Vec<ValidationDiagnostic>,
) {
    if target.id != "esp8266" {
        return;
    }

    let pwm_nodes: Vec<&&FlowNode> = all_nodes
        .iter()
        .filter(|n| matches!(n.node_type.as_str(), "pwm_out" | "pwm"))
        .collect();
    if pwm_nodes.len() > 1 {
        let first_freq = pwm_nodes[0].data.frequency.unwrap_or(1000);
        let first_res = pwm_nodes[0].data.resolution.unwrap_or(10);
        let mismatch = pwm_nodes.iter().skip(1).any(|n| {
            n.data.frequency.unwrap_or(1000) != first_freq || n.data.resolution.unwrap_or(10) != first_res
        });
        if mismatch {
            warn(
                diag,
                pwm_nodes.last().map(|n| n.id.as_str()),
                None,
                "Multiple PWM nodes on ESP8266 specify different frequencies or resolutions; ESP8266 software PWM frequency and resolution are global.".into(),
                "Configure all ESP8266 PWM nodes with the same frequency and resolution to avoid silent overwrites.",
            );
        }
    }

    let tls_nodes: Vec<&&FlowNode> = all_nodes
        .iter()
        .filter(|n| n.node_type == "mqtt_tls")
        .collect();
    if tls_nodes.len() > 1 {
        warn(
            diag,
            tls_nodes.last().map(|n| n.id.as_str()),
            None,
            format!(
                "Flow defines {} MQTT TLS nodes on ESP8266 (~45 KB free heap budget); multiple concurrent BearSSL sessions may exhaust RAM.",
                tls_nodes.len()
            ),
            "Consolidate telemetry onto a single MQTT TLS client node on ESP8266.",
        );
    }
}
