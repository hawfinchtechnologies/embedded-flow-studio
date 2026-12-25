use super::models::TargetDefinition;
use super::pin_helpers::{pin, strap_pin, warn_pin};

/// Returns the datasheet-accurate ESP32-C3 (DevKitM / SuperMini) target definition.
/// Omits forbidden internal SPI flash pins (GPIO12-17) from selectable pinouts.
pub fn get_esp32c3_target() -> TargetDefinition {
    let pins = vec![
        pin(0, "GPIO0", &["GPIO", "ADC1_CH0", "WAKE_GPIO"]),
        pin(1, "GPIO1", &["GPIO", "ADC1_CH1", "WAKE_GPIO"]),
        strap_pin(2, "GPIO2", &["GPIO", "ADC1_CH2", "WAKE_GPIO"], "Strapping pin: Must be HIGH at boot for normal SPI flash boot."),
        pin(3, "GPIO3", &["GPIO", "ADC1_CH3", "WAKE_GPIO"]),
        pin(4, "GPIO4", &["GPIO", "ADC1_CH4", "FSPI_CLK", "WAKE_GPIO"]),
        pin(5, "GPIO5", &["GPIO", "ADC2_CH0", "FSPI_MISO", "WAKE_GPIO"]),
        pin(6, "GPIO6", &["GPIO", "FSPI_MOSI", "UART1_RX"]),
        pin(7, "GPIO7", &["GPIO", "FSPI_CS", "UART1_TX"]),
        strap_pin(8, "GPIO8", &["GPIO", "I2C_SDA"], "Strapping pin: Must be HIGH at boot (also default I2C SDA)."),
        strap_pin(9, "GPIO9", &["GPIO", "I2C_SCL"], "Boot strapping pin (LOW enters download mode; default I2C SCL)."),
        pin(10, "GPIO10", &["GPIO", "PWM"]),
        warn_pin(18, "GPIO18", &["GPIO", "USB_D-"], "Native USB D- pin. Using as GPIO disables USB Serial/JTAG."),
        warn_pin(19, "GPIO19", &["GPIO", "USB_D+"], "Native USB D+ pin. Using as GPIO disables USB Serial/JTAG."),
        warn_pin(20, "GPIO20", &["GPIO", "UART0_RX"], "Default UART0 RX console pin."),
        warn_pin(21, "GPIO21", &["GPIO", "UART0_TX"], "Default UART0 TX console pin."),
    ];

    TargetDefinition {
        id: "esp32c3".into(),
        name: "ESP32-C3 (DevKitM / SuperMini)".into(),
        family: "ESP32".into(),
        vendor: "Espressif Systems".into(),
        architecture: "RISC-V 32-bit Single-Core 160MHz".into(),
        default_baud_rate: 115200,
        supported_flash_modes: vec!["dio".into(), "qio".into(), "dout".into(), "qout".into()],
        supported_flash_frequencies: vec!["40m".into(), "80m".into()],
        pins,
        supported_capabilities: vec![
            "gpio".into(),
            "adc".into(),
            "pwm".into(),
            "i2c".into(),
            "spi".into(),
            "uart_rs232".into(),
            "rs485_modbus".into(),
            "can_bus".into(),
            "wifi".into(),
            "bluetooth_ble".into(),
            "mqtt".into(),
            "usb_native".into(),
            "rtos_freertos".into(),
        ],
    }
}
