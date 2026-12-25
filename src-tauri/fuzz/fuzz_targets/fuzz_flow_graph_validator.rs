#![no_main]

use embedded_studio_lib::core::{FlowGraph, GraphValidator};
use embedded_studio_lib::targets::TargetRegistry;
use libfuzzer_sys::fuzz_target;
use std::sync::OnceLock;

static REGISTRY: OnceLock<TargetRegistry> = OnceLock::new();

fuzz_target!(|data: &[u8]| {
    if let Ok(graph) = serde_json::from_slice::<FlowGraph>(data) {
        let registry = REGISTRY.get_or_init(TargetRegistry::new);
        let _ = GraphValidator::validate(&graph, registry);
    }
});
