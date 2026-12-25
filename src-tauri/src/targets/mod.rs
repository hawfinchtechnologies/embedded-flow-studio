pub mod capabilities;
pub mod esp32;
pub mod esp32c3;
pub mod esp32c6;
pub mod esp32s3;
pub mod esp8266;
pub mod esp_specs;
pub mod models;
pub mod pin_helpers;
pub mod registry;
pub mod rp2040;
pub mod stm32;

pub use capabilities::get_shared_capabilities;
pub use esp_specs::{get_esp_hardware_spec, EspHardwareSpec, SleepWakeKind};
pub use models::*;
pub use registry::TargetRegistry;
