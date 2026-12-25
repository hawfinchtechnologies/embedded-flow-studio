use super::models::TargetDefinition;
use super::pin_helpers::{input_pin, pin, strap_pin, warn_pin};

/// Returns the datasheet-accurate ESP8266 (NodeMCU / Wemos D1 Mini) target definition.
/// Omits forbidden internal SPI flash pins (GPIO6-11) from selectable pinouts.
pub fn get_esp8266_target() -> TargetDefinition {
    let pins = vec![
        strap_pin(
            0,
            "GPIO0 (D3)",
            &["GPIO", "PWM", "BOOT"],
            "Strapping pin: Must be HIGH at boot; pulled LOW enters UART flash mode.",
        ),
        warn_pin(
            1,
            "GPIO1 (TX)",
            &["GPIO", "UART0_TX"],
            "Hardware Serial0 TX (USB console/flashing). Avoid if using Serial Monitor.",
        ),
        strap_pin(
            2,
            "GPIO2 (D4)",
            &["GPIO", "PWM", "UART1_TX", "USER_LED"],
            "Strapping pin: Must be HIGH at boot; drives onboard active-LOW LED.",
        ),
        warn_pin(
            3,
            "GPIO3 (RX)",
            &["GPIO", "UART0_RX"],
            "Hardware Serial0 RX (USB console/flashing). Avoid if using Serial Monitor.",
        ),
        pin(4, "GPIO4 (D2)", &["GPIO", "PWM", "I2C_SDA"]),
        pin(5, "GPIO5 (D1)", &["GPIO", "PWM", "I2C_SCL"]),
        pin(12, "GPIO12 (D6)", &["GPIO", "PWM", "HSPI_MISO"]),
        pin(13, "GPIO13 (D7)", &["GPIO", "PWM", "HSPI_MOSI"]),
        pin(14, "GPIO14 (D5)", &["GPIO", "PWM", "HSPI_SCK"]),
        strap_pin(
            15,
            "GPIO15 (D8)",
            &["GPIO", "PWM", "HSPI_CS"],
            "Strapping pin: Must be LOW at boot (onboard pull-down). Boot fails if pulled HIGH externally.",
        ),
        warn_pin(
            16,
            "GPIO16 (D0)",
            &["GPIO", "WAKE_RST"],
            "Deep-sleep wake pin (wire to RST). No PWM, no interrupts, no INPUT_PULLUP (INPUT_PULLDOWN_16 only).",
        ),
        input_pin(
            17,
            "A0 (ADC0)",
            &["ADC0", "ADC"],
            Some("Single 10-bit (0-1023) analog input only (0-3.3V on NodeMCU/D1 Mini divider; 0-1.0V on bare ESP-12). Cannot be used as digital I/O."),
        ),
    ];

    TargetDefinition {
        id: "esp8266".into(),
        name: "ESP8266 (NodeMCU / D1 Mini)".into(),
        family: "ESP8266".into(),
        vendor: "Espressif Systems".into(),
        architecture: "Xtensa LX106 Single-Core 80/160MHz".into(),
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
            "rf_sub1ghz".into(),
            "wifi".into(),
            "mqtt".into(),
        ],
    }
}
