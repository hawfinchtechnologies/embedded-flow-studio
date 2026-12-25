export interface TargetAiSuggestions {
  flow: readonly string[];
  advice: readonly string[];
}

const TARGET_SUGGESTIONS: Record<string, TargetAiSuggestions> = {
  esp32: {
    flow: [
      "Read soil moisture every 5 seconds, filter with EMA, and trigger relay",
      "I2C temperature sensor to OLED display and publish to MQTT",
      "LoRa receiver to Web Server dashboard with packet indicator LED",
    ],
    advice: [
      "Can I use GPIO 12 for relay output?",
      "Why is ADC2 reading zero when Wi-Fi is connected?",
      "What are the strapping pins on ESP32?",
    ],
  },
  esp32s3: {
    flow: [
      "I2C BMP280 sensor on GPIO 8/9 to OLED display and MQTT",
      "Read analog sensor on ADC1 every 5 seconds, filter with EMA, and trigger relay",
      "LoRa receiver to Web Server dashboard with status LED",
    ],
    advice: [
      "Can I use GPIO 35 on an ESP32-S3 Octal PSRAM board?",
      "What happens if I assign GPIO 19 or GPIO 20 on ESP32-S3?",
      "Which ADC1 pins work alongside Wi-Fi on ESP32-S3?",
    ],
  },
  esp32c3: {
    flow: [
      "Read soil moisture every 10 seconds on ADC1 and publish to MQTT",
      "I2C temperature sensor to OLED display and alarm LED",
      "Read analog sensor, filter with EMA, and trigger threshold relay",
    ],
    advice: [
      "Can I wire an actuator to GPIO 14 on ESP32-C3?",
      "Why is Serial2 unavailable on ESP32-C3?",
      "Which pins support deep-sleep wakeup and ADC1 on ESP32-C3?",
    ],
  },
  esp32c6: {
    flow: [
      "I2C environmental sensor on GPIO 6/7 to OLED display and MQTT",
      "Read analog sensor every 5 seconds and publish to MQTT over Wi-Fi 6",
      "LoRa gateway to Web Server dashboard with indicator LED",
    ],
    advice: [
      "Does ESP32-C6 have ADC2 conflicts with Wi-Fi 6?",
      "Can I use GPIO 12 or GPIO 13 on ESP32-C6?",
      "Which UART port and RTOS core should I use on ESP32-C6?",
    ],
  },
  esp8266: {
    flow: [
      "Read soil moisture on A0 every 5 seconds, filter with EMA, and publish to MQTT",
      "BMP280 I2C temperature sensor on GPIO 4/5 to OLED display and MQTT",
      "Timer trigger every 10 seconds to threshold check and relay output",
    ],
    advice: [
      "Which ESP8266 pins are safe at boot?",
      "Can I use GPIO 16 for PWM or interrupts?",
      "How do I read analog sensors on ESP8266 A0?",
    ],
  },
  rp2040: {
    flow: [
      "Read analog sensor every 5 seconds, filter with EMA, and trigger relay",
      "I2C temperature sensor to OLED display",
      "Timer trigger to threshold alarm latch and LED",
    ],
    advice: [
      "Which GPIO pins support ADC on RP2040?",
      "What are safe digital output pins on RP2040?",
    ],
  },
};

export function getAiSuggestionsForTarget(targetId?: string): TargetAiSuggestions {
  if (targetId && Object.prototype.hasOwnProperty.call(TARGET_SUGGESTIONS, targetId)) {
    return TARGET_SUGGESTIONS[targetId];
  }
  return TARGET_SUGGESTIONS.esp32;
}
