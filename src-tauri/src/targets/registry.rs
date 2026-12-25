use super::esp32::get_esp32_target;
use super::esp32c3::get_esp32c3_target;
use super::esp32c6::get_esp32c6_target;
use super::esp32s3::get_esp32s3_target;
use super::esp8266::get_esp8266_target;
use super::models::TargetDefinition;
use super::rp2040::get_rp2040_target;
use super::stm32::get_stm32f401_target;
use std::collections::HashMap;

pub struct TargetRegistry {
    targets: HashMap<String, TargetDefinition>,
}

impl Default for TargetRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl TargetRegistry {
    pub fn new() -> Self {
        let mut targets = HashMap::new();
        for target in [
            get_esp32_target(),
            get_esp32s3_target(),
            get_esp32c3_target(),
            get_esp32c6_target(),
            get_esp8266_target(),
            get_stm32f401_target(),
            get_rp2040_target(),
        ] {
            targets.insert(target.id.clone(), target);
        }

        Self { targets }
    }

    pub fn get(&self, id: &str) -> Option<&TargetDefinition> {
        self.targets.get(id)
    }

    pub fn list(&self) -> Vec<TargetDefinition> {
        let mut list: Vec<TargetDefinition> = self.targets.values().cloned().collect();
        list.sort_by(|a, b| a.name.cmp(&b.name));
        list
    }
}
