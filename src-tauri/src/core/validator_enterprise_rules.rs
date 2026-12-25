use super::graph::{FlowEdge, FlowGraph, FlowNode};
use super::validator::ValidationDiagnostic;
use super::validator_rules::{collect_all_nodes, MAX_SUBFLOW_DEPTH};
use crate::targets::{get_esp_hardware_spec, TargetDefinition};
use std::collections::HashMap;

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

pub fn validate_enterprise_node(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    match node.node_type.as_str() {
        "spi_device" => validate_spi_device(node, target, diag),
        "rtos_task" => validate_rtos_task(node, target, diag),
        "modbus_tcp" => validate_modbus_tcp(node, target, diag),
        _ => {}
    }
}

fn validate_spi_device(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "spi") {
        err(diag, &node.id, None, format!("Target '{}' does not support SPI peripheral.", target.id), "Select a target with hardware SPI support.");
    }
    match node.data.spi_cs_pin {
        Some(cs) => {
            if !get_esp_hardware_spec(&target.id).is_some_and(|s| s.forbidden_flash_pins.contains(&cs)) {
                if let Some(pin_def) = target.pins.iter().find(|p| p.number == cs) {
                    if pin_def.is_input_only {
                        err(diag, &node.id, Some(cs), format!("SPI CS pin {} ({}) is input-only and cannot drive chip select line.", cs, pin_def.name), "Assign CS to a general-purpose output pin.");
                    }
                } else {
                    err(diag, &node.id, Some(cs), format!("SPI CS pin {} does not exist on target '{}'.", cs, target.name), "Select a valid GPIO pin.");
                }
            }
        }
        None => {
            err(diag, &node.id, None, "SPI Chip Select (CS) pin is required.".into(), "Specify a valid CS GPIO pin.");
        }
    }
    if let Some(ref name) = node.data.sd_file_name {
        if name.trim().is_empty() || (!name.starts_with('/') && !name.chars().all(|c| c.is_alphanumeric() || c == '.' || c == '_' || c == '-')) {
            err(diag, &node.id, None, format!("SD file name '{}' is invalid. Must start with '/' or be a valid FAT filename.", name), "Use format like '/datalog.txt' or 'data.csv'.");
        }
    }
    if let Some(size_kb) = node.data.max_file_size_kb {
        if !(1..=1_048_576).contains(&size_kb) {
            err(diag, &node.id, None, format!("Max file size {} KB is out of valid bounds (1..=1048576 KB).", size_kb), "Set file size threshold between 1 KB and 1 GB.");
        }
    }
}

fn validate_rtos_task(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    let esp_spec = get_esp_hardware_spec(&target.id);
    let supports_rtos = esp_spec
        .map(|s| s.has_rtos)
        .unwrap_or_else(|| target.id == "rp2040" || target.architecture.to_lowercase().contains("dual"));
    if !supports_rtos {
        err(diag, &node.id, None, format!("Target '{}' does not support FreeRTOS task core pinning.", target.id), "Use an ESP32-family board or RP2040 for FreeRTOS tasks.");
    } else if let Some(core) = node.data.core_id {
        let max_core = esp_spec.map(|s| s.core_count.saturating_sub(1)).unwrap_or(1);
        if core > max_core {
            if max_core == 0 {
                err(
                    diag,
                    &node.id,
                    None,
                    format!("FreeRTOS Core ID '{}' is invalid on single-core target '{}'. Only Core 0 is available.", core, target.name),
                    "Assign task affinity to Core 0.",
                );
            } else {
                err(diag, &node.id, None, format!("FreeRTOS Core ID '{}' is invalid. Dual-core targets support Core 0 or Core 1.", core), "Assign task affinity to Core 0 or Core 1.");
            }
        }
    }
    if let Some(stack) = node.data.stack_size {
        if !(2048..=65536).contains(&stack) {
            err(diag, &node.id, None, format!("FreeRTOS stack size {} bytes is out of valid bounds (2048..=65536 bytes).", stack), "Set stack size between 2048 and 65536 bytes.");
        }
    }
    if let Some(prio) = node.data.priority {
        if !(1..=24).contains(&prio) {
            err(diag, &node.id, None, format!("FreeRTOS task priority {} is out of valid range (1..=24).", prio), "Set task priority between 1 (idle) and 24 (high).");
        }
    }
    if let Some(ref name) = node.data.task_name {
        let is_valid_ident = !name.is_empty() && name.len() <= 16 && (name.starts_with(|c: char| c.is_alphabetic() || c == '_')) && name.chars().all(|c| c.is_alphanumeric() || c == '_');
        if !is_valid_ident {
            err(diag, &node.id, None, format!("FreeRTOS task name '{}' is invalid. Must be a valid C identifier up to 16 characters.", name), "Use an alphanumeric identifier like 'WorkerTask_0'.");
        }
    }
    if let Some(delay) = node.data.task_delay_ms {
        if delay == 0 {
            warn(diag, &node.id, None, "Task delay is 0ms, which may starve lower priority tasks or the FreeRTOS IDLE task.".into(), "Specify a positive task delay (e.g. 10ms-1000ms).");
        }
    }
}

fn validate_modbus_tcp(node: &FlowNode, target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    if !target.supported_capabilities.iter().any(|c| c == "wifi") {
        err(diag, &node.id, None, format!("Target '{}' does not support Wi-Fi or Ethernet required for Modbus TCP.", target.id), "Select an ESP32 or network-enabled target.");
    }
    if let Some(port) = node.data.tcp_port {
        if port == 0 {
            err(diag, &node.id, None, "Modbus TCP port cannot be 0.".into(), "Use standard port 502 or a valid port (1..=65535).");
        }
    }
    if let Some(unit_id) = node.data.unit_id {
        if !(1..=247).contains(&unit_id) {
            err(diag, &node.id, None, format!("Modbus TCP Unit ID '{}' is out of valid range (1..=247).", unit_id), "Set Unit ID between 1 and 247.");
        }
    }
    let mode = node.data.modbus_tcp_mode.as_deref().unwrap_or("client");
    if mode == "client" {
        match node.data.server_ip {
            Some(ref ip) if !ip.trim().is_empty() => {
                let is_ipv4 = ip.parse::<std::net::Ipv4Addr>().is_ok();
                let is_hostname = ip.chars().all(|c| c.is_alphanumeric() || c == '.' || c == '-');
                if !is_ipv4 && !is_hostname {
                    err(diag, &node.id, None, format!("Modbus TCP server IP '{}' is invalid.", ip), "Provide a valid IPv4 address or hostname.");
                }
            }
            _ => {
                err(diag, &node.id, None, "Modbus TCP client requires a remote server IP address or hostname.".into(), "Specify remote server IP (e.g. '192.168.1.100').");
            }
        }
    }
    if let Some(count) = node.data.reg_count {
        if !(1..=125).contains(&count) {
            err(diag, &node.id, None, format!("Modbus register count {} is out of valid range (1..=125).", count), "Set register count between 1 and 125.");
        }
    }
    if let Some(fc) = node.data.modbus_function {
        if fc != 3 && fc != 6 && fc != 16 {
            err(diag, &node.id, None, format!("Modbus TCP function code '{}' is unsupported. Only FC03, FC06, and FC16 are supported.", fc), "Select FC03 (Read), FC06 (Write Single), or FC16 (Write Multiple).");
        }
    }
    let start_addr = u32::from(node.data.start_address.unwrap_or(0));
    let reg_count = u32::from(node.data.reg_count.unwrap_or(2));
    if (1..=125).contains(&reg_count) && start_addr + reg_count > 65_536 {
        err(
            diag,
            &node.id,
            None,
            format!(
                "Modbus TCP register range ({}..{}) exceeds maximum 16-bit address 65535.",
                start_addr,
                start_addr + reg_count - 1
            ),
            "Lower Start Address or Register Count so Start Address + Count <= 65536.",
        );
    }
}

fn collect_all_edges(graph: &FlowGraph) -> Vec<&FlowEdge> {
    fn walk<'a>(nodes: &'a [FlowNode], depth: usize, out: &mut Vec<&'a FlowEdge>) {
        for node in nodes {
            if node.node_type == "subflow" && depth < MAX_SUBFLOW_DEPTH {
                if let Some(ref edges) = node.data.subflow_edges {
                    out.extend(edges.iter());
                }
                if let Some(ref children) = node.data.subflow_nodes {
                    walk(children, depth + 1, out);
                }
            }
        }
    }
    let mut out: Vec<&FlowEdge> = graph.edges.iter().collect();
    walk(&graph.nodes, 0, &mut out);
    out
}

fn parse_modbus_write_handle_index(handle: Option<&str>) -> Option<usize> {
    let trimmed = handle?.trim();
    let suffix = trimmed
        .strip_prefix("writeVal_")
        .or_else(|| trimmed.strip_prefix("write_val_"))
        .or_else(|| trimmed.strip_prefix("reg_"))
        .or_else(|| trimmed.strip_prefix("reg"))?;
    if suffix.is_empty() || !suffix.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    let idx = suffix.parse::<usize>().ok()?;
    (idx < 125).then_some(idx)
}

fn is_modbus_write_edge(edge: &FlowEdge, node_types: &HashMap<&str, &str>) -> bool {
    if edge.target_handle.as_deref() == Some("trigger") {
        return false;
    }
    let is_trigger_source = node_types
        .get(edge.source.as_str())
        .is_some_and(|t| *t == "interval_timer" || *t == "rtos_task");
    if is_trigger_source && edge.target_handle.as_deref().unwrap_or("").is_empty() {
        return false;
    }
    true
}

pub fn validate_enterprise_graph_rules(graph: &FlowGraph, _target: &TargetDefinition, diag: &mut Vec<ValidationDiagnostic>) {
    let all_nodes = collect_all_nodes(&graph.nodes);
    let all_edges = collect_all_edges(graph);
    let has_wifi = all_nodes.iter().any(|n| n.node_type == "wifi");
    let has_modbus_tcp = all_nodes.iter().any(|n| n.node_type == "modbus_tcp");

    if has_modbus_tcp && !has_wifi {
        diag.push(ValidationDiagnostic {
            severity: "ERROR".into(),
            node_id: None,
            pin: None,
            message: "Flow contains Modbus TCP node but Wi-Fi Station node is missing.".into(),
            suggestion: Some("Add a Wi-Fi Station node to provide network connectivity for Modbus TCP.".into()),
        });
    }

    let node_types: HashMap<&str, &str> = all_nodes
        .iter()
        .map(|n| (n.id.as_str(), n.node_type.as_str()))
        .collect();
    let mut server_ports: HashMap<u16, &str> = HashMap::new();

    for node in all_nodes.iter().filter(|n| n.node_type == "modbus_tcp") {
        let mode = node.data.modbus_tcp_mode.as_deref().unwrap_or("client");
        let fc = node.data.modbus_function.unwrap_or(3);
        let configured_count = usize::from(node.data.reg_count.unwrap_or(2));
        let port = node.data.tcp_port.unwrap_or(502);

        if mode == "server" && port > 0 {
            if let Some(other_id) = server_ports.insert(port, node.id.as_str()) {
                warn(
                    diag,
                    &node.id,
                    None,
                    format!(
                        "Modbus TCP Server '{}' shares TCP port {} with server node '{}'.",
                        node.id, port, other_id
                    ),
                    "Assign a distinct TCP port to each Modbus TCP Server node.",
                );
            }
        }

        let write_edges: Vec<&FlowEdge> = all_edges
            .iter()
            .copied()
            .filter(|e| e.target == node.id && is_modbus_write_edge(e, &node_types))
            .collect();

        if mode == "client" && fc == 3 && !write_edges.is_empty() {
            warn(
                diag,
                &node.id,
                None,
                format!(
                    "Modbus TCP Client '{}' is set to FC03 (Read) but has {} wired write input(s).",
                    node.id,
                    write_edges.len()
                ),
                "Switch Mode to Server (Slave) or set Function Code to FC06/FC16 to write registers.",
            );
        }

        let max_explicit_needed = write_edges
            .iter()
            .filter_map(|e| parse_modbus_write_handle_index(e.target_handle.as_deref()))
            .map(|idx| idx + 1)
            .max()
            .unwrap_or(0);
        let required_slots = write_edges.len().max(max_explicit_needed);

        if (1..=125).contains(&configured_count) && required_slots > configured_count {
            warn(
                diag,
                &node.id,
                None,
                format!(
                    "Modbus TCP node '{}' requires {} holding register slot(s), exceeding configured Count ({}).",
                    node.id, required_slots, configured_count
                ),
                "Increase Register Count to cover all mapped write inputs (firmware auto-expands up to 125).",
            );
        }
    }
}
