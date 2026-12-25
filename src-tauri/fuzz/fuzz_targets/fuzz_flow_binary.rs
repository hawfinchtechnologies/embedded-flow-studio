#![no_main]

use embedded_studio_lib::core::FlowStorage;
use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    let _ = FlowStorage::decode_flow(data);
});
