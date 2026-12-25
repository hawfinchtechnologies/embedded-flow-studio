#![no_main]

use embedded_studio_lib::core::audit::{verify_journal_lines, verify_signature, AuditEvent};
use libfuzzer_sys::fuzz_target;

const FUZZ_KEY: [u8; 32] = [0x42u8; 32];

fuzz_target!(|data: &[u8]| {
    if let Ok(event) = serde_json::from_slice::<AuditEvent>(data) {
        let _ = verify_signature(&event, &FUZZ_KEY);
    }
    if let Ok(text) = std::str::from_utf8(data) {
        let _ = verify_journal_lines(text, &FUZZ_KEY);
    }
});
