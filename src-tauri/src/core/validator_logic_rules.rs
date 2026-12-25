use super::graph::FlowNode;
use super::validator::ValidationDiagnostic;

pub fn validate_logic_node(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    match node.node_type.as_str() {
        "logic_gate" => validate_logic_gate(node, diag),
        "latch" => validate_latch(node, diag),
        "counter" => validate_counter(node, diag),
        _ => {}
    }
}

fn err(diag: &mut Vec<ValidationDiagnostic>, id: &str, msg: String, sugg: &str) {
    diag.push(ValidationDiagnostic {
        severity: "ERROR".into(),
        node_id: Some(id.to_string()),
        pin: None,
        message: msg,
        suggestion: Some(sugg.into()),
    });
}

fn warn(diag: &mut Vec<ValidationDiagnostic>, id: &str, msg: String, sugg: &str) {
    diag.push(ValidationDiagnostic {
        severity: "WARNING".into(),
        node_id: Some(id.to_string()),
        pin: None,
        message: msg,
        suggestion: Some(sugg.into()),
    });
}

fn validate_logic_gate(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    if let Some(ref gt) = node.data.gate_type {
        let upper = gt.trim().to_uppercase();
        let valid_gates = ["AND", "OR", "NAND", "NOR", "XOR"];
        if !valid_gates.contains(&upper.as_str()) {
            err(
                diag,
                &node.id,
                format!("Invalid logic gate type '{}'. Allowed: AND, OR, NAND, NOR, XOR.", gt),
                "Select a supported gate type.",
            );
        }
    }

    if let Some(count) = node.data.input_count {
        if !(2..=4).contains(&count) {
            err(
                diag,
                &node.id,
                format!("Logic gate input count {} is invalid. Must be between 2 and 4.", count),
                "Set input count to 2, 3, or 4.",
            );
        }
    }
}

fn validate_latch(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    if let Some(auto_reset) = node.data.auto_reset_ms {
        if auto_reset > 0 && auto_reset < 5 {
            warn(
                diag,
                &node.id,
                format!("Auto-reset time {}ms is very short and may be missed by FreeRTOS tick.", auto_reset),
                "Consider setting auto-reset duration to at least 10ms.",
            );
        }
    }
}

fn validate_counter(node: &FlowNode, diag: &mut Vec<ValidationDiagnostic>) {
    if let Some(max) = node.data.max_count {
        if max < 1 {
            err(
                diag,
                &node.id,
                "Counter max count must be at least 1.".into(),
                "Set maxCount to 1 or greater.",
            );
        }
    }

    if let Some(step) = node.data.step_value {
        if step < 1 {
            err(
                diag,
                &node.id,
                "Counter step value must be at least 1.".into(),
                "Set stepValue to 1 or greater.",
            );
        }
    }

    if let Some(every) = node.data.output_on_every {
        if every < 1 {
            err(
                diag,
                &node.id,
                "Counter outputOnEvery must be at least 1.".into(),
                "Set outputOnEvery to 1 or greater.",
            );
        }
    }

    if let (Some(step), Some(max)) = (node.data.step_value, node.data.max_count) {
        if max >= 1 && step > max {
            warn(
                diag,
                &node.id,
                format!("Counter step value ({}) exceeds max count ({}). It will overflow on first pulse.", step, max),
                "Ensure stepValue <= maxCount for normal pulse counting.",
            );
        }
    }
}
