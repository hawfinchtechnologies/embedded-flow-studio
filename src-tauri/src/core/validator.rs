use super::graph::{FlowGraph, FlowNode};
use super::validator_enterprise_rules::{validate_enterprise_graph_rules, validate_enterprise_node};
use super::validator_esp8266_rules::{validate_esp8266_graph_rules, validate_esp8266_node_rules};
use super::validator_esp_rules::{validate_esp_graph_rules, validate_esp_node_rules};
use super::validator_industrial_rules::{validate_industrial_graph_rules, validate_industrial_node};
use super::validator_logic_rules::validate_logic_node;
use super::validator_protocol_rules::validate_protocol_node;
use super::validator_rules::{
    collect_all_nodes, validate_data_logic_node, validate_peripheral_node, MAX_SUBFLOW_DEPTH,
};
use super::validator_sensor_rules::{validate_sensor_graph_rules, validate_sensor_node};
use crate::targets::{get_esp_hardware_spec, TargetDefinition, TargetRegistry};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PinUsageRole {
    Exclusive,
    I2cSda,
    I2cScl,
}

#[derive(Default)]
struct GraphFeatureFlags {
    has_wifi: bool,
    has_web_server: bool,
    has_deep_sleep: bool,
    has_mqtt_sub: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValidationDiagnostic {
    pub severity: String, // "ERROR", "WARNING", "INFO"
    pub node_id: Option<String>,
    pub pin: Option<u32>,
    pub message: String,
    pub suggestion: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValidationReport {
    pub is_valid: bool,
    pub error_count: usize,
    pub warning_count: usize,
    pub diagnostics: Vec<ValidationDiagnostic>,
}

pub struct GraphValidator;

impl GraphValidator {
    pub fn validate(graph: &FlowGraph, registry: &TargetRegistry) -> ValidationReport {
        let mut diagnostics = Vec::new();
        let target = match registry.get(&graph.target_id) {
            Some(t) => t,
            None => {
                let is_empty = graph.target_id.trim().is_empty();
                let (message, suggestion) = if is_empty {
                    (
                        "No Target Silicon selected.".into(),
                        "Select a Target Silicon board profile in the left sidebar before validating or flashing.".into(),
                    )
                } else {
                    (
                        format!("Unknown target hardware ID '{}'", graph.target_id),
                        "Select an official target from the hardware target registry.".into(),
                    )
                };
                diagnostics.push(ValidationDiagnostic {
                    severity: "ERROR".into(), node_id: None, pin: None, message, suggestion: Some(suggestion),
                });
                return ValidationReport { is_valid: false, error_count: 1, warning_count: 0, diagnostics };
            }
        };

        let mut pin_usage: HashMap<u32, Vec<(String, PinUsageRole)>> = HashMap::new();
        let mut flags = GraphFeatureFlags::default();

        for node in &graph.nodes {
            Self::validate_node_recursive(node, target, &mut pin_usage, &mut flags, &mut diagnostics, 0);
        }

        // Domain-specific cross-node and graph-level validation rules (inspecting subflows too)
        let all_nodes = collect_all_nodes(&graph.nodes);
        validate_esp_graph_rules(&all_nodes, target, &mut diagnostics);
        validate_esp8266_graph_rules(&all_nodes, target, &mut diagnostics);
        validate_sensor_graph_rules(graph, registry, &mut diagnostics);
        validate_industrial_graph_rules(graph, target, &mut diagnostics);
        validate_enterprise_graph_rules(graph, target, &mut diagnostics);

        if flags.has_web_server && flags.has_deep_sleep {
            diagnostics.push(ValidationDiagnostic {
                severity: "WARNING".into(),
                node_id: None,
                pin: None,
                message: "Flow contains both Web Server and Deep Sleep nodes.".into(),
                suggestion: Some(format!("Web dashboard will be unreachable while {} is asleep.", target.name)),
            });
        }

        if flags.has_mqtt_sub && !flags.has_wifi {
            diagnostics.push(ValidationDiagnostic {
                severity: "ERROR".into(),
                node_id: None,
                pin: None,
                message: "Flow contains MQTT Subscriber but Wi-Fi Station node is missing.".into(),
                suggestion: Some("Add a Wi-Fi Station node to connect to the MQTT broker.".into()),
            });
        }

        // Check for pin conflicts (allowing shared I2C SDA/SCL bus pins across I2C peripherals)
        for (pin, usages) in pin_usage {
            let mut distinct_nodes: Vec<String> = Vec::new();
            for (id, _) in &usages {
                if !distinct_nodes.contains(id) {
                    distinct_nodes.push(id.clone());
                }
            }
            if distinct_nodes.len() > 1 {
                let all_sda = usages.iter().all(|(_, r)| *r == PinUsageRole::I2cSda);
                let all_scl = usages.iter().all(|(_, r)| *r == PinUsageRole::I2cScl);
                if !all_sda && !all_scl {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: distinct_nodes.first().cloned(),
                        pin: Some(pin),
                        message: format!(
                            "Hardware conflict: Pin {} is assigned to multiple nodes: {}",
                            pin,
                            distinct_nodes.join(", ")
                        ),
                        suggestion: Some("Assign each physical peripheral to a unique GPIO pin (I2C SDA/SCL may be shared across I2C devices).".into()),
                    });
                }
            }
        }

        // Check disconnected non-infrastructure nodes
        let connected_nodes: HashSet<String> = graph
            .edges
            .iter()
            .flat_map(|e| vec![e.source.clone(), e.target.clone()])
            .collect();

        for node in &graph.nodes {
            let is_infra = matches!(node.node_type.as_str(), "wifi" | "web_server" | "esp_now" | "deep_sleep" | "ota_update");
            if !is_infra && !connected_nodes.contains(&node.id) {
                diagnostics.push(ValidationDiagnostic {
                    severity: "WARNING".into(),
                    node_id: Some(node.id.clone()),
                    pin: node.data.pin.or(node.data.adc_pin),
                    message: format!("Node '{}' ({}) is not connected to any other node.", node.id, node.node_type),
                    suggestion: Some("Connect inputs and outputs to complete the data flow.".into()),
                });
            }
        }

        let error_count = diagnostics.iter().filter(|d| d.severity == "ERROR").count();
        let warning_count = diagnostics.iter().filter(|d| d.severity == "WARNING").count();

        ValidationReport {
            is_valid: error_count == 0,
            error_count,
            warning_count,
            diagnostics,
        }
    }

    fn validate_node_recursive(
        node: &FlowNode,
        target: &TargetDefinition,
        pin_usage: &mut HashMap<u32, Vec<(String, PinUsageRole)>>,
        flags: &mut GraphFeatureFlags,
        diagnostics: &mut Vec<ValidationDiagnostic>,
        depth: usize,
    ) {
        match node.node_type.as_str() {
            "wifi" => flags.has_wifi = true,
            "web_server" => flags.has_web_server = true,
            "deep_sleep" => {
                flags.has_deep_sleep = true;
                if let Some(wake_pin) = node.data.wake_pin {
                    pin_usage.entry(wake_pin).or_default().push((node.id.clone(), PinUsageRole::Exclusive));
                }
            }
            "mqtt_sub" => flags.has_mqtt_sub = true,
            _ => {}
        }

        validate_esp_node_rules(node, target, diagnostics);
        validate_esp8266_node_rules(node, target, diagnostics);
        validate_peripheral_node(node, &target.id, diagnostics);
        validate_data_logic_node(node, diagnostics);
        validate_sensor_node(node, &target.id, diagnostics);
        validate_protocol_node(node, target, diagnostics);
        validate_logic_node(node, diagnostics);
        validate_industrial_node(node, target, diagnostics);
        validate_enterprise_node(node, target, diagnostics);

        let is_i2c = matches!(node.node_type.as_str(), "i2c_sensor" | "oled_display");
        if let Some(sda) = node.data.i2c_sda {
            let role = if is_i2c { PinUsageRole::I2cSda } else { PinUsageRole::Exclusive };
            pin_usage.entry(sda).or_default().push((node.id.clone(), role));
        }
        if let Some(scl) = node.data.i2c_scl {
            let role = if is_i2c { PinUsageRole::I2cScl } else { PinUsageRole::Exclusive };
            pin_usage.entry(scl).or_default().push((node.id.clone(), role));
        }

        let effective_pin = node.data.pin.or(node.data.adc_pin);
        for opt_pin in [
            effective_pin,
            node.data.rx_pin,
            node.data.tx_pin,
            node.data.de_pin,
            node.data.spi_cs_pin,
            node.data.spi_clk_pin,
            node.data.spi_mosi_pin,
            node.data.spi_miso_pin,
            node.data.reset_pin,
            node.data.irq_pin,
        ]
        .into_iter()
        .flatten()
        {
            pin_usage.entry(opt_pin).or_default().push((node.id.clone(), PinUsageRole::Exclusive));
        }

        if let Some(pin) = effective_pin {
            Self::validate_primary_pin(node, pin, target, diagnostics);
        }

        if node.node_type == "subflow" {
            if let Some(ref children) = node.data.subflow_nodes {
                if depth >= MAX_SUBFLOW_DEPTH {
                    diagnostics.push(ValidationDiagnostic {
                        severity: "ERROR".into(),
                        node_id: Some(node.id.clone()),
                        pin: None,
                        message: format!("Subflow '{}' exceeds maximum nesting depth of {}.", node.id, MAX_SUBFLOW_DEPTH),
                        suggestion: Some("Flatten deeply nested subflows before validating.".into()),
                    });
                } else {
                    for child in children {
                        Self::validate_node_recursive(child, target, pin_usage, flags, diagnostics, depth + 1);
                    }
                }
            }
        }
    }

    fn validate_primary_pin(
        node: &FlowNode,
        pin: u32,
        target: &TargetDefinition,
        diagnostics: &mut Vec<ValidationDiagnostic>,
    ) {
        let esp_spec = get_esp_hardware_spec(&target.id);
        if esp_spec.is_some_and(|s| s.forbidden_flash_pins.contains(&pin)) {
            return;
        }
        let Some(pin_def) = target.pins.iter().find(|p| p.number == pin) else {
            diagnostics.push(ValidationDiagnostic {
                severity: "ERROR".into(),
                node_id: Some(node.id.clone()),
                pin: Some(pin),
                message: format!("Pin {} does not exist on target '{}'", pin, target.name),
                suggestion: Some("Refer to the chip datasheet pinout.".into()),
            });
            return;
        };

        if matches!(node.node_type.as_str(), "gpio_out" | "pwm_out" | "pwm") && pin_def.is_input_only {
            let hint = esp_spec
                .map(|s| format!("Assign this node to a general-purpose output pin (e.g. {}).", s.safe_gpio_hint))
                .unwrap_or_else(|| "Assign this node to a general-purpose output pin.".into());
            diagnostics.push(ValidationDiagnostic {
                severity: "ERROR".into(),
                node_id: Some(node.id.clone()),
                pin: Some(pin),
                message: format!("Pin {} ({}) is input-only and cannot be used as an output.", pin, pin_def.name),
                suggestion: Some(hint),
            });
        }

        if pin_def.is_strapping_pin {
            diagnostics.push(ValidationDiagnostic {
                severity: "WARNING".into(),
                node_id: Some(node.id.clone()),
                pin: Some(pin),
                message: format!("Pin {} ({}) is a hardware strapping pin.", pin, pin_def.name),
                suggestion: pin_def.warning.clone().or_else(|| Some("Use caution: pin states at boot impact chip flashing.".into())),
            });
        }

        if matches!(node.node_type.as_str(), "adc_in" | "adc")
            && !pin_def.capabilities.iter().any(|c| c.starts_with("ADC"))
        {
            let hint = esp_spec
                .map(|s| format!("Select an ADC-capable pin ({}).", s.safe_adc_hint))
                .unwrap_or_else(|| format!("Select an ADC-capable pin for {}.", target.name));
            diagnostics.push(ValidationDiagnostic {
                severity: "ERROR".into(),
                node_id: Some(node.id.clone()),
                pin: Some(pin),
                message: format!("Pin {} does not support ADC on target '{}'.", pin, target.id),
                suggestion: Some(hint),
            });
        }
    }
}

#[cfg(test)]
#[path = "validator_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "validator_sensor_tests.rs"]
mod sensor_tests;

#[cfg(test)]
#[path = "validator_protocol_tests.rs"]
mod protocol_tests;

#[cfg(test)]
#[path = "validator_industrial_tests.rs"]
mod industrial_tests;

#[cfg(test)]
#[path = "validator_enterprise_tests.rs"]
mod enterprise_tests;

#[cfg(test)]
#[path = "validator_modbus_tcp_tests.rs"]
mod modbus_tcp_tests;

#[cfg(test)]
#[path = "validator_slice1_tests.rs"]
mod slice1_tests;

#[cfg(test)]
#[path = "validator_esp_tests.rs"]
mod esp_tests;

#[cfg(test)]
#[path = "validator_esp8266_tests.rs"]
mod esp8266_tests;
