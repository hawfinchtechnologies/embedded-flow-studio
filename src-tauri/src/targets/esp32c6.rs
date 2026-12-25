use super::models::TargetDefinition;
use super::pin_helpers::{pin, strap_pin, warn_pin};

/// Returns the datasheet-accurate ESP32-C6-DevKitC-1 target definition.
/// Omits forbidden internal SPI flash pins (GPIO24-30) from selectable pinouts.
pub fn get_esp32c6_target() -> TargetDefinition {
    let pins = vec![
        pin(0, "GPIO0", &["GPIO", "ADC1_CH0", "LP_GPIO0", "WAKE_GPIO"]),
        pin(1, "GPIO1", &["GPIO", "ADC1_CH1", "LP_GPIO1", "WAKE_GPIO"]),
        pin(2, "GPIO2", &["GPIO", "ADC1_CH2", "LP_GPIO2", "WAKE_GPIO"]),
        pin(3, "GPIO3", &["GPIO", "ADC1_CH3", "LP_GPIO3", "WAKE_GPIO"]),
        pin(4, "GPIO4", &["GPIO", "ADC1_CH4", "LP_GPIO4", "WAKE_GPIO"]),
        pin(5, "GPIO5", &["GPIO", "ADC1_CH5", "LP_GPIO5", "WAKE_GPIO"]),
        pin(6, "GPIO6", &["GPIO", "ADC1_CH6", "I2C_SDA", "LP_GPIO6", "WAKE_GPIO"]),
        pin(7, "GPIO7", &["GPIO", "I2C_SCL", "LP_GPIO7", "WAKE_GPIO"]),
        strap_pin(8, "GPIO8", &["GPIO", "RGB_LED"], "Strapping pin: Must be HIGH at boot for normal SPI flash boot."),
        strap_pin(9, "GPIO9", &["GPIO"], "Boot strapping pin (LOW enters USB/UART download mode)."),
        pin(10, "GPIO10", &["GPIO", "PWM"]),
        pin(11, "GPIO11", &["GPIO"]),
        warn_pin(12, "GPIO12", &["GPIO", "USB_D-"], "Native USB D- pin. Using as GPIO disables USB Serial/JTAG."),
        warn_pin(13, "GPIO13", &["GPIO", "USB_D+"], "Native USB D+ pin. Using as GPIO disables USB Serial/JTAG."),
        pin(14, "GPIO14", &["GPIO"]),
        strap_pin(15, "GPIO15", &["GPIO"], "Strapping pin: JTAG / SDIO timing control."),
        warn_pin(16, "GPIO16", &["GPIO", "UART0_TX"], "Default UART0 TX console pin."),
        warn_pin(17, "GPIO17", &["GPIO", "UART0_RX"], "Default UART0 RX console pin."),
        pin(18, "GPIO18", &["GPIO", "FSPI_CS"]),
        pin(19, "GPIO19", &["GPIO", "FSPI_MOSI"]),
        pin(20, "GPIO20", &["GPIO", "FSPI_MISO"]),
        pin(21, "GPIO21", &["GPIO", "FSPI_CLK"]),
        pin(22, "GPIO22", &["GPIO", "UART1_RX"]),
        pin(23, "GPIO23", &["GPIO", "UART1_TX"]),
    ];

    TargetDefinition {
        id: "esp32c6".into(),
        name: "ESP32-C6-DevKitC-1".into(),
        family: "ESP32".into(),
        vendor: "Espressif Systems".into(),
        architecture: "RISC-V 32-bit Single-Core 160MHz + LP Core".into(),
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
            "wifi6".into(),
            "bluetooth_ble".into(),
            "ieee802154".into(),
            "mqtt".into(),
            "usb_native".into(),
            "rtos_freertos".into(),
        ],
    }
}
