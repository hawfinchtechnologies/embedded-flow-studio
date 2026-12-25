#![no_main]

use embedded_studio_lib::cli::{parse_args, should_run_headless};
use embedded_studio_lib::commands::audit_cmd::validate_audit_export_path;
use embedded_studio_lib::commands::flow_cmd::validate_flow_path;
use embedded_studio_lib::commands::history_cmd::sanitize_id;
use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    if let Ok(text) = std::str::from_utf8(data) {
        let mut args = vec!["embedded-studio".to_string()];
        for token in text.split('\n').take(32) {
            if !token.is_empty() {
                args.push(token.to_string());
            }
        }
        let _ = should_run_headless(&args);
        let _ = parse_args(&args);
        let _ = validate_flow_path(text, false);
        let _ = validate_audit_export_path(text);
        let _ = sanitize_id(text);
    }
});
