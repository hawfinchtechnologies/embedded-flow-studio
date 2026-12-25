use super::models::PinDefinition;

fn to_caps(caps: &[&str]) -> Vec<String> {
    caps.iter().map(|cap| (*cap).to_string()).collect()
}

/// Builds a standard bidirectional GPIO pin definition without warnings.
pub fn pin(number: u32, name: &str, caps: &[&str]) -> PinDefinition {
    PinDefinition {
        number,
        name: name.to_string(),
        capabilities: to_caps(caps),
        is_input_only: false,
        is_strapping_pin: false,
        warning: None,
    }
}

/// Builds a bidirectional GPIO pin definition carrying a hardware usage warning
/// (e.g. native USB D+/D-, Octal PSRAM, or wake/boot notes).
pub fn warn_pin(number: u32, name: &str, caps: &[&str], warning: &str) -> PinDefinition {
    PinDefinition {
        number,
        name: name.to_string(),
        capabilities: to_caps(caps),
        is_input_only: false,
        is_strapping_pin: false,
        warning: Some(warning.to_string()),
    }
}

/// Builds a hardware boot-strapping GPIO pin definition.
pub fn strap_pin(number: u32, name: &str, caps: &[&str], warning: &str) -> PinDefinition {
    PinDefinition {
        number,
        name: name.to_string(),
        capabilities: to_caps(caps),
        is_input_only: false,
        is_strapping_pin: true,
        warning: Some(warning.to_string()),
    }
}

/// Builds an input-only pin definition (such as ESP32 GPIO34-39 or ESP8266 A0).
pub fn input_pin(number: u32, name: &str, caps: &[&str], warning: Option<&str>) -> PinDefinition {
    PinDefinition {
        number,
        name: name.to_string(),
        capabilities: to_caps(caps),
        is_input_only: true,
        is_strapping_pin: false,
        warning: warning.map(str::to_string),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pin_helpers_populate_fields_correctly() {
        let p = pin(4, "GPIO4", &["GPIO", "ADC1_CH3"]);
        assert_eq!(p.number, 4);
        assert_eq!(p.name, "GPIO4");
        assert_eq!(p.capabilities, vec!["GPIO", "ADC1_CH3"]);
        assert!(!p.is_input_only);
        assert!(!p.is_strapping_pin);
        assert!(p.warning.is_none());

        let w = warn_pin(19, "GPIO19", &["GPIO", "USB_D-"], "Native USB D-");
        assert!(!w.is_input_only);
        assert!(!w.is_strapping_pin);
        assert_eq!(w.warning.as_deref(), Some("Native USB D-"));

        let s = strap_pin(9, "GPIO9", &["GPIO"], "BOOT strap");
        assert!(!s.is_input_only);
        assert!(s.is_strapping_pin);
        assert_eq!(s.warning.as_deref(), Some("BOOT strap"));

        let i = input_pin(17, "A0", &["ADC"], Some("10-bit input only"));
        assert!(i.is_input_only);
        assert!(!i.is_strapping_pin);
        assert_eq!(i.warning.as_deref(), Some("10-bit input only"));
    }
}
