use super::models::{PinDefinition, TargetDefinition};

pub fn get_rp2040_target() -> TargetDefinition {
    let pin_specs: &[(u32, &str, &[&str], Option<&str>)] = &[
        (0, "GP0", &["GPIO", "UART0_TX", "I2C0_SDA", "PWM0_A"], None),
        (1, "GP1", &["GPIO", "UART0_RX", "I2C0_SCL", "PWM0_B"], None),
        (2, "GP2", &["GPIO", "I2C1_SDA", "PWM1_A"], None),
        (3, "GP3", &["GPIO", "I2C1_SCL", "PWM1_B"], None),
        (4, "GP4", &["GPIO", "UART1_TX", "I2C0_SDA", "PWM2_A"], None),
        (5, "GP5", &["GPIO", "UART1_RX", "I2C0_SCL", "PWM2_B"], None),
        (6, "GP6", &["GPIO", "I2C1_SDA", "PWM3_A"], None),
        (7, "GP7", &["GPIO", "I2C1_SCL", "PWM3_B"], None),
        (8, "GP8", &["GPIO", "UART1_TX", "I2C0_SDA", "PWM4_A"], None),
        (9, "GP9", &["GPIO", "UART1_RX", "I2C0_SCL", "PWM4_B"], None),
        (10, "GP10", &["GPIO", "I2C1_SDA", "PWM5_A"], None),
        (11, "GP11", &["GPIO", "I2C1_SCL", "PWM5_B"], None),
        (12, "GP12", &["GPIO", "UART0_TX", "I2C0_SDA", "PWM6_A"], None),
        (13, "GP13", &["GPIO", "UART0_RX", "I2C0_SCL", "PWM6_B"], None),
        (14, "GP14", &["GPIO", "I2C1_SDA", "PWM7_A"], None),
        (15, "GP15", &["GPIO", "I2C1_SCL", "PWM7_B"], None),
        (16, "GP16", &["GPIO", "SPI0_RX", "UART0_TX"], None),
        (17, "GP17", &["GPIO", "SPI0_CS", "UART0_RX"], None),
        (18, "GP18", &["GPIO", "SPI0_SCK", "I2C1_SDA"], None),
        (19, "GP19", &["GPIO", "SPI0_TX", "I2C1_SCL"], None),
        (20, "GP20", &["GPIO", "UART1_TX"], None),
        (21, "GP21", &["GPIO", "UART1_RX"], None),
        (22, "GP22", &["GPIO"], None),
        (23, "GP23", &["GPIO"], None),
        (24, "GP24", &["GPIO"], None),
        (25, "GP25", &["GPIO", "USER_LED"], Some("On-board green LED.")),
        (26, "GP26", &["GPIO", "ADC0", "ADC", "I2C1_SDA"], None),
        (27, "GP27", &["GPIO", "ADC1", "ADC", "I2C1_SCL"], None),
        (28, "GP28", &["GPIO", "ADC2", "ADC"], None),
    ];

    let pins = pin_specs
        .iter()
        .map(|&(num, name, caps, warning)| PinDefinition {
            number: num,
            name: name.into(),
            capabilities: caps.iter().map(|&c| c.into()).collect(),
            is_input_only: false,
            is_strapping_pin: false,
            warning: warning.map(|w| w.into()),
        })
        .collect();

    TargetDefinition {
        id: "rp2040".into(),
        name: "Raspberry Pi Pico (RP2040)".into(),
        family: "RP2040".into(),
        vendor: "Raspberry Pi".into(),
        architecture: "Dual ARM Cortex-M0+ @ 133MHz".into(),
        default_baud_rate: 115200,
        supported_flash_modes: vec!["picotool".into(), "uf2".into(), "swd".into()],
        supported_flash_frequencies: vec!["133m".into()],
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
        ],
    }
}
