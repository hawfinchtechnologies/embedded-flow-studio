use super::models::{PinDefinition, TargetDefinition};

pub fn get_stm32f401_target() -> TargetDefinition {
    let pins = vec![
        PinDefinition {
            number: 1,
            name: "PA0".into(),
            capabilities: vec!["GPIO".into(), "ADC1_IN0".into(), "TIM2_CH1".into(), "WKUP".into()],
            is_input_only: false,
            is_strapping_pin: false,
            warning: None,
        },
        PinDefinition {
            number: 2,
            name: "PA1".into(),
            capabilities: vec!["GPIO".into(), "ADC1_IN1".into(), "TIM2_CH2".into(), "UART4_RX".into()],
            is_input_only: false,
            is_strapping_pin: false,
            warning: None,
        },
        PinDefinition {
            number: 3,
            name: "PA2".into(),
            capabilities: vec!["GPIO".into(), "ADC1_IN2".into(), "TIM2_CH3".into(), "USART2_TX".into()],
            is_input_only: false,
            is_strapping_pin: false,
            warning: None,
        },
        PinDefinition {
            number: 4,
            name: "PA3".into(),
            capabilities: vec!["GPIO".into(), "ADC1_IN3".into(), "TIM2_CH4".into(), "USART2_RX".into()],
            is_input_only: false,
            is_strapping_pin: false,
            warning: None,
        },
        PinDefinition {
            number: 8,
            name: "PB6".into(),
            capabilities: vec!["GPIO".into(), "I2C1_SCL".into(), "TIM4_CH1".into()],
            is_input_only: false,
            is_strapping_pin: false,
            warning: None,
        },
        PinDefinition {
            number: 9,
            name: "PB7".into(),
            capabilities: vec!["GPIO".into(), "I2C1_SDA".into(), "TIM4_CH2".into()],
            is_input_only: false,
            is_strapping_pin: false,
            warning: None,
        },
        PinDefinition {
            number: 10,
            name: "PC13".into(),
            capabilities: vec!["GPIO".into(), "USER_LED".into()],
            is_input_only: false,
            is_strapping_pin: false,
            warning: Some("On-board LED (Active LOW).".into()),
        },
    ];

    TargetDefinition {
        id: "stm32f401".into(),
        name: "STM32F401 (BlackPill)".into(),
        family: "STM32".into(),
        vendor: "STMicroelectronics".into(),
        architecture: "ARM Cortex-M4 84MHz".into(),
        default_baud_rate: 115200,
        supported_flash_modes: vec!["swd".into(), "dfu_usb".into()],
        supported_flash_frequencies: vec!["84m".into()],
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
        ],
    }
}
