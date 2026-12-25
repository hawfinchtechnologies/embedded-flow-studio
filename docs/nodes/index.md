# Block Library Reference

Embedded Flow Studio provides a complete suite of hardware, protocol, cloud, timing, logic, and Subflow blocks designed for deterministic bare-metal execution.

---

## Library Overview

```text
┌────────────────────────────────────────────────────────────────────────────────┐
│                            BLOCK LIBRARY AT A GLANCE                           │
├───────────────────┬───────────────────┬───────────────────┬────────────────────┤
│ Analog & Digital  │ Protocols & Buses │ Wireless & Cloud  │ Logic & Formatting │
├───────────────────┼───────────────────┼───────────────────┼────────────────────┤
│ gpio_in           │ uart_node         │ wifi              │ logic_gate         │
│ gpio_out          │ modbus_rtu        │ mqtt_pub          │ latch              │
│ debounce          │ modbus_tcp        │ mqtt_sub          │ counter            │
│ adc_in            │ lora_p2p          │ mqtt_tls          │ rate_limiter       │
│ pwm_out           │                   │ ble_notify        │ signal_filter      │
├───────────────────┼───────────────────┤ esp_now           │ threshold          │
│ Sensors & Output  │ Tasks & Power     │ web_server        │ math_map           │
├───────────────────┼───────────────────┤ ota_update        │ string_format      │
│ i2c_sensor        │ interval_timer    │                   │ json_extract       │
│ oled_display      │ rtos_task         │                   │ custom_code        │
│ spi_device        │ deep_sleep        │                   │ subflow            │
│                   │ proc_stats        │                   │                    │
└───────────────────┴───────────────────┴───────────────────┴────────────────────┘
```

---

## Category Deep Dives

- **[Analog & Digital I/O](analog-digital.md)**: `gpio_in` (with `debounceMs`), `gpio_out`, `debounce`, `adc_in`, `pwm_out`.
- **[Sensors, Displays & Storage](sensors-storage.md)**: `i2c_sensor`, `oled_display`, `spi_device`.
- **[Timing, Multitasking & Logic](timing-logic.md)**: `interval_timer`, `rtos_task`, `logic_gate`, `latch`, `counter`, plus **[Subflows](../tooling/subflows.md)** (`subflow`).
- **[Data Transformation & Formatting](data-transform.md)**: `threshold`, `math_map`, `signal_filter`, `rate_limiter`, `string_format`, `json_extract`, `custom_code`.
- **[Industrial Protocols & Serial Buses](industrial-protocols.md)**: `uart_node`, `modbus_rtu`, `modbus_tcp`, `lora_p2p`.
- **[Wireless Connectivity & Cloud](wireless-cloud.md)**: `wifi`, `mqtt_pub`, `mqtt_sub`, `mqtt_tls`, `ble_notify`, `esp_now`, `web_server`, `ota_update`.
- **[Power Management & Diagnostics](system-diagnostics.md)**: `deep_sleep`, `proc_stats`.
