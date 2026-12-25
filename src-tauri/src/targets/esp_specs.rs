/// Deep-sleep external wake mechanism supported by an Espressif chip family.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SleepWakeKind {
    /// Classic RTC ext0 wake (`esp_sleep_enable_ext0_wakeup`) on ESP32 / ESP32-S3.
    Ext0,
    /// RISC-V GPIO deep-sleep wake (`esp_deep_sleep_enable_gpio_wakeup`) on ESP32-C3 / ESP32-C6.
    GpioWakeup,
    /// ESP8266 timer wake requiring physical GPIO16 (D0) -> RST bridge; arbitrary wake pins unsupported.
    Gpio16Rst,
}

/// Datasheet-verified hardware specification for a Tier 1 Espressif target.
#[derive(Debug, Clone, Copy)]
pub struct EspHardwareSpec {
    pub id: &'static str,
    pub display_name: &'static str,
    pub is_esp8266: bool,
    pub core_count: u8,
    pub has_rtos: bool,
    pub has_ble: bool,
    pub has_wifi6: bool,
    pub has_ieee802154: bool,
    pub has_usb_native: bool,
    pub has_internal_temp_sensor: bool,
    pub adc_bits: u8,
    pub adc1_pins: &'static [u32],
    pub adc2_pins: &'static [u32],
    pub forbidden_flash_pins: &'static [u32],
    pub usb_pins: &'static [u32],
    pub psram_warn_pins: &'static [u32],
    pub strapping_pins: &'static [u32],
    pub ledc_max_channels: Option<usize>,
    pub max_hw_uart_port: Option<u8>,
    pub sleep_wake_kind: SleepWakeKind,
    pub wake_pins: &'static [u32],
    pub default_i2c_sda: u32,
    pub default_i2c_scl: u32,
    pub safe_gpio_hint: &'static str,
    pub safe_adc_hint: &'static str,
}

pub const ESP32_SPEC: EspHardwareSpec = EspHardwareSpec {
    id: "esp32",
    display_name: "ESP32-WROOM-32",
    is_esp8266: false,
    core_count: 2,
    has_rtos: true,
    has_ble: true,
    has_wifi6: false,
    has_ieee802154: false,
    has_usb_native: false,
    has_internal_temp_sensor: true,
    adc_bits: 12,
    adc1_pins: &[32, 33, 34, 35, 36, 39],
    adc2_pins: &[0, 2, 4, 12, 13, 14, 15, 25, 26, 27],
    forbidden_flash_pins: &[6, 7, 8, 9, 10, 11],
    usb_pins: &[],
    psram_warn_pins: &[16, 17],
    strapping_pins: &[0, 2, 5, 12, 15],
    ledc_max_channels: Some(16),
    max_hw_uart_port: Some(2),
    sleep_wake_kind: SleepWakeKind::Ext0,
    wake_pins: &[0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39],
    default_i2c_sda: 21,
    default_i2c_scl: 22,
    safe_gpio_hint: "GPIO4, GPIO13, GPIO18, GPIO19, GPIO21, GPIO22, GPIO23, GPIO25-27, GPIO32-33",
    safe_adc_hint: "ADC1 pins (GPIO32-36, GPIO39)",
};

pub const ESP32S3_SPEC: EspHardwareSpec = EspHardwareSpec {
    id: "esp32s3",
    display_name: "ESP32-S3-DevKitC-1",
    is_esp8266: false,
    core_count: 2,
    has_rtos: true,
    has_ble: true,
    has_wifi6: false,
    has_ieee802154: false,
    has_usb_native: true,
    has_internal_temp_sensor: true,
    adc_bits: 12,
    adc1_pins: &[1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    adc2_pins: &[11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    forbidden_flash_pins: &[26, 27, 28, 29, 30, 31, 32],
    usb_pins: &[19, 20],
    psram_warn_pins: &[33, 34, 35, 36, 37],
    strapping_pins: &[0, 3, 45, 46],
    ledc_max_channels: Some(8),
    max_hw_uart_port: Some(2),
    sleep_wake_kind: SleepWakeKind::Ext0,
    wake_pins: &[
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
    ],
    default_i2c_sda: 8,
    default_i2c_scl: 9,
    safe_gpio_hint: "GPIO1-2, GPIO4-18, GPIO21, GPIO38-42",
    safe_adc_hint: "ADC1 pins (GPIO1-10)",
};

pub const ESP32C3_SPEC: EspHardwareSpec = EspHardwareSpec {
    id: "esp32c3",
    display_name: "ESP32-C3 (DevKitM / SuperMini)",
    is_esp8266: false,
    core_count: 1,
    has_rtos: true,
    has_ble: true,
    has_wifi6: false,
    has_ieee802154: false,
    has_usb_native: true,
    has_internal_temp_sensor: true,
    adc_bits: 12,
    adc1_pins: &[0, 1, 2, 3, 4],
    adc2_pins: &[5],
    forbidden_flash_pins: &[12, 13, 14, 15, 16, 17],
    usb_pins: &[18, 19],
    psram_warn_pins: &[],
    strapping_pins: &[2, 8, 9],
    ledc_max_channels: Some(6),
    max_hw_uart_port: Some(1),
    sleep_wake_kind: SleepWakeKind::GpioWakeup,
    wake_pins: &[0, 1, 2, 3, 4, 5],
    default_i2c_sda: 8,
    default_i2c_scl: 9,
    safe_gpio_hint: "GPIO0-1, GPIO3-7, GPIO10",
    safe_adc_hint: "ADC1 pins (GPIO0-4)",
};

pub const ESP32C6_SPEC: EspHardwareSpec = EspHardwareSpec {
    id: "esp32c6",
    display_name: "ESP32-C6-DevKitC-1",
    is_esp8266: false,
    core_count: 1,
    has_rtos: true,
    has_ble: true,
    has_wifi6: true,
    has_ieee802154: true,
    has_usb_native: true,
    has_internal_temp_sensor: true,
    adc_bits: 12,
    adc1_pins: &[0, 1, 2, 3, 4, 5, 6],
    adc2_pins: &[],
    forbidden_flash_pins: &[24, 25, 26, 27, 28, 29, 30],
    usb_pins: &[12, 13],
    psram_warn_pins: &[],
    strapping_pins: &[8, 9, 15],
    ledc_max_channels: Some(6),
    max_hw_uart_port: Some(1),
    sleep_wake_kind: SleepWakeKind::GpioWakeup,
    wake_pins: &[0, 1, 2, 3, 4, 5, 6, 7],
    default_i2c_sda: 6,
    default_i2c_scl: 7,
    safe_gpio_hint: "GPIO0-7, GPIO10-11, GPIO18-23",
    safe_adc_hint: "ADC1 pins (GPIO0-6)",
};

pub const ESP8266_SPEC: EspHardwareSpec = EspHardwareSpec {
    id: "esp8266",
    display_name: "ESP8266 (NodeMCU / D1 Mini)",
    is_esp8266: true,
    core_count: 1,
    has_rtos: false,
    has_ble: false,
    has_wifi6: false,
    has_ieee802154: false,
    has_usb_native: false,
    has_internal_temp_sensor: false,
    adc_bits: 10,
    adc1_pins: &[17],
    adc2_pins: &[],
    forbidden_flash_pins: &[6, 7, 8, 9, 10, 11],
    usb_pins: &[],
    psram_warn_pins: &[],
    strapping_pins: &[0, 2, 15],
    ledc_max_channels: None,
    max_hw_uart_port: None,
    sleep_wake_kind: SleepWakeKind::Gpio16Rst,
    wake_pins: &[],
    default_i2c_sda: 4,
    default_i2c_scl: 5,
    safe_gpio_hint: "GPIO4 (D2), GPIO5 (D1), GPIO12 (D6), GPIO13 (D7), GPIO14 (D5)",
    safe_adc_hint: "A0 (Pin 17, 10-bit 0-1023)",
};

pub const ALL_ESP_SPECS: &[&EspHardwareSpec] = &[
    &ESP32_SPEC,
    &ESP32S3_SPEC,
    &ESP32C3_SPEC,
    &ESP32C6_SPEC,
    &ESP8266_SPEC,
];

/// Returns the datasheet-exact hardware specification for any Tier 1 Espressif target.
pub fn get_esp_hardware_spec(target_id: &str) -> Option<&'static EspHardwareSpec> {
    match target_id {
        "esp32" => Some(&ESP32_SPEC),
        "esp32s3" => Some(&ESP32S3_SPEC),
        "esp32c3" => Some(&ESP32C3_SPEC),
        "esp32c6" => Some(&ESP32C6_SPEC),
        "esp8266" => Some(&ESP8266_SPEC),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_all_five_tier1_specs_resolve_and_unknown_returns_none() {
        for id in ["esp32", "esp32s3", "esp32c3", "esp32c6", "esp8266"] {
            let spec = get_esp_hardware_spec(id).expect("expected Tier 1 ESP spec");
            assert_eq!(spec.id, id);
        }
        for unknown in ["", "rp2040", "stm32f401", "esp32s9", "ESP32"] {
            assert!(get_esp_hardware_spec(unknown).is_none());
        }
    }

    #[test]
    fn test_no_pin_overlaps_with_forbidden_flash_pins() {
        for spec in ALL_ESP_SPECS {
            assert!(
                !spec.forbidden_flash_pins.is_empty(),
                "{} must define forbidden SPI flash pins",
                spec.id
            );
            for &pin in spec.adc1_pins {
                assert!(
                    !spec.forbidden_flash_pins.contains(&pin),
                    "{}: ADC1 pin {} overlaps forbidden flash pins",
                    spec.id,
                    pin
                );
                assert!(
                    !spec.adc2_pins.contains(&pin),
                    "{}: pin {} appears in both ADC1 and ADC2",
                    spec.id,
                    pin
                );
            }
            for &pin in spec.adc2_pins {
                assert!(
                    !spec.forbidden_flash_pins.contains(&pin),
                    "{}: ADC2 pin {} overlaps forbidden flash pins",
                    spec.id,
                    pin
                );
            }
            for &pin in spec.wake_pins {
                assert!(
                    !spec.forbidden_flash_pins.contains(&pin),
                    "{}: wake pin {} overlaps forbidden flash pins",
                    spec.id,
                    pin
                );
            }
            assert_ne!(spec.default_i2c_sda, spec.default_i2c_scl);
            assert!(!spec.forbidden_flash_pins.contains(&spec.default_i2c_sda));
            assert!(!spec.forbidden_flash_pins.contains(&spec.default_i2c_scl));
            assert!(!spec.usb_pins.contains(&spec.default_i2c_sda));
            assert!(!spec.usb_pins.contains(&spec.default_i2c_scl));
        }
    }

    #[test]
    fn test_datasheet_exact_hardware_invariants() {
        let esp32 = get_esp_hardware_spec("esp32").unwrap();
        assert_eq!(esp32.core_count, 2);
        assert_eq!(esp32.adc_bits, 12);
        assert_eq!(esp32.ledc_max_channels, Some(16));
        assert_eq!(esp32.max_hw_uart_port, Some(2));
        assert_eq!(esp32.sleep_wake_kind, SleepWakeKind::Ext0);
        assert_eq!(esp32.forbidden_flash_pins, &[6, 7, 8, 9, 10, 11]);

        let s3 = get_esp_hardware_spec("esp32s3").unwrap();
        assert_eq!(s3.core_count, 2);
        assert!(s3.has_usb_native);
        assert_eq!(s3.usb_pins, &[19, 20]);
        assert_eq!(s3.psram_warn_pins, &[33, 34, 35, 36, 37]);
        assert_eq!(s3.forbidden_flash_pins, &[26, 27, 28, 29, 30, 31, 32]);
        assert_eq!(s3.ledc_max_channels, Some(8));
        assert_eq!(s3.max_hw_uart_port, Some(2));
        assert_eq!(s3.sleep_wake_kind, SleepWakeKind::Ext0);
        assert_eq!(s3.wake_pins.len(), 22);

        let c3 = get_esp_hardware_spec("esp32c3").unwrap();
        assert_eq!(c3.core_count, 1);
        assert!(c3.has_rtos);
        assert!(c3.has_ble);
        assert_eq!(c3.usb_pins, &[18, 19]);
        assert_eq!(c3.forbidden_flash_pins, &[12, 13, 14, 15, 16, 17]);
        assert_eq!(c3.ledc_max_channels, Some(6));
        assert_eq!(c3.max_hw_uart_port, Some(1));
        assert_eq!(c3.sleep_wake_kind, SleepWakeKind::GpioWakeup);
        assert_eq!(c3.wake_pins, &[0, 1, 2, 3, 4, 5]);

        let c6 = get_esp_hardware_spec("esp32c6").unwrap();
        assert_eq!(c6.core_count, 1);
        assert!(c6.has_wifi6);
        assert!(c6.has_ieee802154);
        assert!(c6.adc2_pins.is_empty());
        assert_eq!(c6.usb_pins, &[12, 13]);
        assert_eq!(c6.forbidden_flash_pins, &[24, 25, 26, 27, 28, 29, 30]);
        assert_eq!(c6.ledc_max_channels, Some(6));
        assert_eq!(c6.max_hw_uart_port, Some(1));
        assert_eq!(c6.sleep_wake_kind, SleepWakeKind::GpioWakeup);
        assert_eq!(c6.wake_pins, &[0, 1, 2, 3, 4, 5, 6, 7]);

        let e8266 = get_esp_hardware_spec("esp8266").unwrap();
        assert!(e8266.is_esp8266);
        assert_eq!(e8266.core_count, 1);
        assert!(!e8266.has_rtos);
        assert!(!e8266.has_ble);
        assert!(!e8266.has_internal_temp_sensor);
        assert_eq!(e8266.adc_bits, 10);
        assert_eq!(e8266.adc1_pins, &[17]);
        assert_eq!(e8266.ledc_max_channels, None);
        assert_eq!(e8266.max_hw_uart_port, None);
        assert_eq!(e8266.sleep_wake_kind, SleepWakeKind::Gpio16Rst);
        assert!(e8266.wake_pins.is_empty());
        assert_eq!(e8266.forbidden_flash_pins, &[6, 7, 8, 9, 10, 11]);
    }
}
