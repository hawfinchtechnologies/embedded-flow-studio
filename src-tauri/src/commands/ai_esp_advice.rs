use super::ai_cmd::HardwareAdvice;

/// Returns chip-specific hardware constraint guidance for ESP32-S3, ESP32-C3, ESP32-C6, and ESP8266.
pub fn explain_esp32_family_constraint(
    target_id: &str,
    q: &str,
    pin: Option<u32>,
) -> Option<HardwareAdvice> {
    match target_id {
        "esp32s3" => Some(explain_esp32s3(q, pin)),
        "esp32c3" => Some(explain_esp32c3(q, pin)),
        "esp32c6" => Some(explain_esp32c6(q, pin)),
        "esp8266" => Some(explain_esp8266(q, pin)),
        _ => None,
    }
}

fn explain_esp32s3(q: &str, pin: Option<u32>) -> HardwareAdvice {
    if pin.is_some_and(|p| (26..=32).contains(&p)) || q.contains("flash") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-S3 Internal SPI Flash Pin Restriction".into(),
            severity: "CRITICAL".into(),
            explanation: "GPIO 26-32 are connected to the internal QSPI flash bus on ESP32-S3. Driving them crashes execution or corrupts flash access.".into(),
            recommendation: "Never assign external peripherals to GPIO 26-32. Use general-purpose pins such as GPIO 4-18 or GPIO 38-42.".into(),
            safe_alternatives: vec![4, 5, 6, 7, 8, 9, 10, 14, 15, 16],
        };
    }
    if pin.is_some_and(|p| (33..=37).contains(&p)) || q.contains("psram") || q.contains("octal") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-S3 Octal PSRAM Reserved Pins (GPIO 33-37)".into(),
            severity: "WARNING".into(),
            explanation: "On ESP32-S3 N8R8 and N16R8 modules with Octal PSRAM, GPIO 33-37 carry SPIIO4-SPIIO7 and SPIDQS signals.".into(),
            recommendation: "Leave GPIO 33-37 unassigned when using Octal PSRAM boards; pick GPIO 4-18 or GPIO 38-42 instead.".into(),
            safe_alternatives: vec![4, 5, 6, 7, 14, 15, 16, 38, 39, 40],
        };
    }
    if pin.is_some_and(|p| [19, 20].contains(&p)) || q.contains("usb") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-S3 Native USB D-/D+ Pins (GPIO 19-20)".into(),
            severity: "WARNING".into(),
            explanation: "GPIO 19 (USB_D-) and GPIO 20 (USB_D+) drive the built-in USB Serial/JTAG interface. Reconfiguring them cuts off USB serial logs and auto-flashing.".into(),
            recommendation: "Reserve GPIO 19 and 20 for native USB CDC-on-Boot unless flashing exclusively via UART0.".into(),
            safe_alternatives: vec![4, 5, 6, 7, 8, 9, 10],
        };
    }
    if pin.is_some_and(|p| [0, 3, 45, 46].contains(&p)) || q.contains("strapping") || q.contains("boot") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-S3 Boot Strapping Pins (GPIO 0, 3, 45, 46)".into(),
            severity: "WARNING".into(),
            explanation: "GPIO 0, 3, 45 (VDD_SPI), and 46 are sampled at reset to choose download mode, JTAG source, and flash voltage.".into(),
            recommendation: "Avoid external pull resistors that fight reset levels on strapping pins; use standard GPIOs for relays.".into(),
            safe_alternatives: vec![4, 5, 6, 7, 14, 15, 16, 21],
        };
    }
    if q.contains("adc2") || q.contains("adc") || q.contains("wifi") || pin.is_some_and(|p| (11..=20).contains(&p)) {
        return HardwareAdvice {
            pin,
            topic: "ESP32-S3 ADC1 vs ADC2 & Wi-Fi Coexistence".into(),
            severity: "WARNING".into(),
            explanation: "ADC2 pins (GPIO 11-20) conflict with Wi-Fi on ESP32-S3. ADC1 spans GPIO 1-10 and works reliably while Wi-Fi is active.".into(),
            recommendation: "Connect analog sensors to ADC1 pins (GPIO 1-10) whenever Wi-Fi or MQTT is active.".into(),
            safe_alternatives: vec![1, 2, 4, 5, 6, 7, 8, 9, 10],
        };
    }
    HardwareAdvice {
        pin,
        topic: "ESP32-S3-DevKitC-1 Hardware Advisory".into(),
        severity: "INFO".into(),
        explanation: "ESP32-S3 is dual-core (Core 0/1) with 8 LEDC PWM channels, UART1/UART2, RTC wake on GPIO 0-21, and native USB on GPIO 19/20.".into(),
        recommendation: "Use ADC1 (GPIO 1-10) for analog, GPIO 8/9 for I2C, and avoid flash pins GPIO 26-32 and Octal PSRAM GPIO 33-37.".into(),
        safe_alternatives: vec![4, 5, 6, 7, 8, 9, 10, 14, 15, 16],
    }
}

fn explain_esp32c3(q: &str, pin: Option<u32>) -> HardwareAdvice {
    if pin.is_some_and(|p| (12..=17).contains(&p)) || q.contains("flash") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C3 Internal SPI Flash Pin Restriction (GPIO 12-17)".into(),
            severity: "CRITICAL".into(),
            explanation: "GPIO 12-17 are wired to the internal SPI flash on ESP32-C3. Using them causes boot loops or immediate crashes.".into(),
            recommendation: "Never wire peripherals to GPIO 12-17. Use safe GPIOs such as GPIO 0-7 or GPIO 10.".into(),
            safe_alternatives: vec![0, 1, 3, 4, 5, 6, 7, 10],
        };
    }
    if pin.is_some_and(|p| [18, 19].contains(&p)) || q.contains("usb") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C3 Native USB D-/D+ Pins (GPIO 18-19)".into(),
            severity: "WARNING".into(),
            explanation: "GPIO 18 (USB_D-) and GPIO 19 (USB_D+) are dedicated to the built-in USB Serial/JTAG controller.".into(),
            recommendation: "Keep GPIO 18-19 free for USB CDC-on-Boot serial console and flashing.".into(),
            safe_alternatives: vec![0, 1, 3, 4, 5, 6, 7, 10],
        };
    }
    if q.contains("uart") || q.contains("serial2") || q.contains("modbus") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C3 Single Peripheral UART (Serial1 Only)".into(),
            severity: "WARNING".into(),
            explanation: "ESP32-C3 has only two hardware UARTs: UART0 (console/USB) and UART1 (Serial1). Serial2 does not exist.".into(),
            recommendation: "Configure UART and Modbus RTU nodes to use Serial1 (default RX=GPIO6, TX=GPIO7).".into(),
            safe_alternatives: vec![6, 7, 10],
        };
    }
    if q.contains("sleep") || q.contains("wake") || q.contains("rtos") || q.contains("core") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C3 Single-Core RISC-V & GPIO Deep-Sleep Wake".into(),
            severity: "INFO".into(),
            explanation: "ESP32-C3 is a single-core RISC-V MCU (FreeRTOS tasks run on Core 0 only) and uses esp_deep_sleep_enable_gpio_wakeup on GPIO 0-5 instead of ext0.".into(),
            recommendation: "Pin RTOS tasks to Core 0 and choose GPIO 0-5 for external deep-sleep wake.".into(),
            safe_alternatives: vec![0, 1, 3, 4, 5],
        };
    }
    if q.contains("adc2") || q.contains("adc") || q.contains("wifi") || pin == Some(5) {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C3 ADC1 (GPIO 0-4) vs ADC2 (GPIO 5)".into(),
            severity: "WARNING".into(),
            explanation: "GPIO 5 is ADC2 on ESP32-C3 and shares hardware with Wi-Fi. ADC1 spans GPIO 0-4.".into(),
            recommendation: "Use ADC1 pins (GPIO 0-4) for reliable analog sampling when Wi-Fi is active.".into(),
            safe_alternatives: vec![0, 1, 3, 4],
        };
    }
    HardwareAdvice {
        pin,
        topic: "ESP32-C3 Hardware Advisory".into(),
        severity: "INFO".into(),
        explanation: "ESP32-C3 is single-core RISC-V with 6 LEDC PWM channels, Serial1 only, GPIO 0-5 deep-sleep wake, and strapping pins GPIO 2, 8, 9.".into(),
        recommendation: "Avoid SPI flash GPIO 12-17 and native USB GPIO 18-19; use GPIO 8/9 for I2C and GPIO 0-4 for ADC1.".into(),
        safe_alternatives: vec![0, 1, 3, 4, 6, 7, 10],
    }
}

fn explain_esp32c6(q: &str, pin: Option<u32>) -> HardwareAdvice {
    if pin.is_some_and(|p| (24..=30).contains(&p)) || q.contains("flash") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C6 Internal SPI Flash Pin Restriction (GPIO 24-30)".into(),
            severity: "CRITICAL".into(),
            explanation: "GPIO 24-30 connect to internal SPI flash on ESP32-C6 and must never be used as user GPIOs.".into(),
            recommendation: "Select user GPIOs within GPIO 0-23 (avoiding native USB GPIO 12-13 and strapping GPIO 8, 9, 15).".into(),
            safe_alternatives: vec![0, 1, 2, 3, 4, 5, 6, 7, 10, 11],
        };
    }
    if pin.is_some_and(|p| [12, 13].contains(&p)) || q.contains("usb") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C6 Native USB D-/D+ Pins (GPIO 12-13)".into(),
            severity: "WARNING".into(),
            explanation: "GPIO 12 (USB_D-) and GPIO 13 (USB_D+) drive the native USB Serial/JTAG controller on ESP32-C6.".into(),
            recommendation: "Keep GPIO 12-13 dedicated to USB CDC-on-Boot; use GPIO 6/7 for I2C and GPIO 22/23 for Serial1.".into(),
            safe_alternatives: vec![2, 3, 4, 5, 6, 7, 10, 11, 22, 23],
        };
    }
    if q.contains("adc") || q.contains("analog") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C6 ADC1 Only (GPIO 0-6, No ADC2 Wi-Fi Conflict)".into(),
            severity: "INFO".into(),
            explanation: "ESP32-C6 has a single 12-bit ADC1 controller on GPIO 0-6 and no ADC2 unit, so analog reads do not conflict with Wi-Fi 6.".into(),
            recommendation: "Connect analog sensors to GPIO 0-6 (ADC1_CH0..CH6).".into(),
            safe_alternatives: vec![0, 1, 2, 3, 4, 5, 6],
        };
    }
    if q.contains("uart") || q.contains("serial2") || q.contains("modbus") || q.contains("sleep") || q.contains("rtos") {
        return HardwareAdvice {
            pin,
            topic: "ESP32-C6 Single-Core RISC-V, Serial1 & LP GPIO Wake (0-7)".into(),
            severity: "INFO".into(),
            explanation: "ESP32-C6 runs FreeRTOS on single HP Core 0, exposes Serial1 (no Serial2; default RX=22, TX=23), and wakes from deep sleep via gpio_wakeup on LP GPIO 0-7.".into(),
            recommendation: "Use Core 0 for RTOS tasks, Serial1 for UART/Modbus, GPIO 0-7 for wake, and board core esp32:esp32 >= 3.0.0.".into(),
            safe_alternatives: vec![0, 1, 2, 3, 6, 7, 10, 22, 23],
        };
    }
    HardwareAdvice {
        pin,
        topic: "ESP32-C6 Wi-Fi 6 & BLE 5.3 Hardware Advisory".into(),
        severity: "INFO".into(),
        explanation: "ESP32-C6 offers Wi-Fi 6 (802.11ax), BLE 5.3, IEEE 802.15.4, 6 LEDC channels, ADC1 on GPIO 0-6, and strapping pins GPIO 8, 9, 15.".into(),
        recommendation: "Avoid flash pins GPIO 24-30 and native USB GPIO 12-13. Ensure esp32:esp32 core >= 3.0.0 is installed.".into(),
        safe_alternatives: vec![2, 3, 4, 5, 6, 7, 10, 11, 18, 22, 23],
    }
}

fn explain_esp8266(q: &str, pin: Option<u32>) -> HardwareAdvice {
    if pin.is_some_and(|p| (6..=11).contains(&p)) || q.contains("flash") {
        return HardwareAdvice {
            pin,
            topic: "ESP8266 Internal SPI Flash Pin Restriction (GPIO 6-11)".into(),
            severity: "CRITICAL".into(),
            explanation: "GPIO 6-11 connect directly to the internal SPI flash chip on ESP8266 modules. Driving them crashes execution or prevents boot.".into(),
            recommendation: "Never assign external peripherals to GPIO 6-11. Use GPIO 4 (D2), GPIO 5 (D1), GPIO 12 (D6), GPIO 13 (D7), or GPIO 14 (D5).".into(),
            safe_alternatives: vec![4, 5, 12, 13, 14],
        };
    }
    if pin == Some(16) || q.contains("gpio16") || q.contains("gpio 16") || q.contains("d0") || q.contains("sleep") || q.contains("wake") || q.contains("pwm") || q.contains("irq") {
        return HardwareAdvice {
            pin: pin.or(Some(16)),
            topic: "ESP8266 GPIO16 (D0) Deep-Sleep Wake & I/O Constraints".into(),
            severity: "WARNING".into(),
            explanation: "GPIO 16 (D0) is dedicated to deep-sleep timer wake (wire D0 to RST) and does not support software PWM, hardware interrupts (attachInterrupt), or INPUT_PULLUP (only INPUT_PULLDOWN_16).".into(),
            recommendation: "Reserve GPIO 16 for deep-sleep wake or simple digital output. Use GPIO 4, 5, 12, 13, or 14 for PWM, interrupts, and pull-up inputs.".into(),
            safe_alternatives: vec![4, 5, 12, 13, 14],
        };
    }
    if pin == Some(17) || q.contains("a0") || q.contains("adc") || q.contains("analog") {
        return HardwareAdvice {
            pin: Some(17),
            topic: "ESP8266 Single 10-Bit Analog Input (A0 / Pin 17)".into(),
            severity: "INFO".into(),
            explanation: "ESP8266 has one 10-bit (0-1023) analog input on A0 (pin 17) with no attenuation register and no digital I/O support. NodeMCU/D1 Mini boards include a voltage divider for 0-3.3V (bare ESP-12 is 0-1.0V).".into(),
            recommendation: "Connect analog sensors exclusively to A0 (pin 17) and keep digital sensors on GPIO 4, 5, 12, 13, or 14.".into(),
            safe_alternatives: vec![17],
        };
    }
    if pin.is_some_and(|p| [0, 2, 15].contains(&p)) || q.contains("strapping") || q.contains("boot") {
        return HardwareAdvice {
            pin,
            topic: "ESP8266 Boot Strapping Pins (GPIO 0, 2, 15)".into(),
            severity: "WARNING".into(),
            explanation: "GPIO 0 (D3) and GPIO 2 (D4, onboard active-LOW LED) must be HIGH at boot, while GPIO 15 (D8) must stay LOW at boot.".into(),
            recommendation: "Avoid external pulls or relays that invert boot levels on GPIO 0, 2, or 15; prefer GPIO 4, 5, 12, 13, or 14.".into(),
            safe_alternatives: vec![4, 5, 12, 13, 14],
        };
    }
    if q.contains("uart") || q.contains("serial") || q.contains("modbus") || q.contains("softwareserial") {
        return HardwareAdvice {
            pin,
            topic: "ESP8266 SoftwareSerial UART & Modbus RTU".into(),
            severity: "INFO".into(),
            explanation: "UART0 (GPIO 1/3) is tied to USB flashing/console and UART1 (GPIO 2) is TX-only. Secondary serial and Modbus RTU use bundled SoftwareSerial (recommended <= 115200 baud).".into(),
            recommendation: "Use SoftwareSerial on GPIO 12 (RX) and GPIO 13 (TX) with DE on GPIO 4 at 9600-115200 baud.".into(),
            safe_alternatives: vec![12, 13, 4, 5],
        };
    }
    HardwareAdvice {
        pin,
        topic: "ESP8266 (NodeMCU / D1 Mini) Hardware Advisory".into(),
        severity: "INFO".into(),
        explanation: "ESP8266 is a single-core Wi-Fi MCU without BLE or FreeRTOS. It provides safe GPIOs 4/5/12/13/14, single 10-bit ADC on A0 (17), SoftwareSerial, and fixed HSPI on GPIO 12/13/14.".into(),
        recommendation: "Avoid SPI flash pins GPIO 6-11, watch strapping pins 0/2/15, use GPIO 4/5 for I2C, and wire GPIO 16 (D0) to RST for deep sleep.".into(),
        safe_alternatives: vec![4, 5, 12, 13, 14],
    }
}

/// Target-safe default pins for AI prompt-synthesized flows.
pub fn prompt_default_pins(target_id: &str) -> (u32, u32, u32, u32, u32, u32, u32) {
    // Returns: (adc, gpio_out, i2c_sda, i2c_scl, lora_cs, lora_rst, lora_irq)
    match target_id {
        "esp32s3" => (1, 5, 8, 9, 10, 14, 4),
        "esp32c3" => (1, 10, 8, 9, 7, 3, 10),
        "esp32c6" => (1, 10, 6, 7, 18, 11, 10),
        "esp8266" => (17, 5, 4, 5, 15, 5, 4),
        "rp2040" => (26, 25, 4, 5, 17, 20, 21),
        _ => (34, 2, 21, 22, 5, 14, 2),
    }
}
