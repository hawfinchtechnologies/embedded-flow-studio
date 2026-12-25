import { describe, expect, it } from "vitest";
import {
  TARGET_PROFILES,
  getTargetProfile,
  resolveCodegenTarget,
  type SupportedEspTargetId,
} from "../services/codegen";

const ALL_TARGETS: SupportedEspTargetId[] = [
  "esp32",
  "esp32s3",
  "esp32c3",
  "esp32c6",
  "esp8266",
];

describe("TargetProfile unified multi-ESP specifications", () => {
  it("resolves all 5 Tier 1 ESP targets and falls back safely to esp32", () => {
    for (const id of ALL_TARGETS) {
      expect(resolveCodegenTarget(id)).toBe(id);
      expect(getTargetProfile(id).id).toBe(id);
    }

    expect(resolveCodegenTarget(undefined)).toBe("esp32");
    expect(resolveCodegenTarget("")).toBe("esp32");
    expect(resolveCodegenTarget("unknown-mcu")).toBe("esp32");
    expect(resolveCodegenTarget("toString")).toBe("esp32");
    expect(getTargetProfile("invalid").id).toBe("esp32");
  });

  it("enforces ADC resolution and max raw values across ESP32-family vs ESP8266", () => {
    for (const id of ["esp32", "esp32s3", "esp32c3", "esp32c6"] as const) {
      const p = TARGET_PROFILES[id];
      expect(p.adcBits).toBe(12);
      expect(p.adcMaxRaw).toBe(4095);
      expect(p.runtimeEngine).toBe("esp32_arduino");
      expect(p.isEsp8266).toBe(false);
      expect(p.wifiHeader).toBe("<WiFi.h>");
      expect(p.hasRtos).toBe(true);
      expect(p.hasBle).toBe(true);
      expect(p.hasInternalTempSensor).toBe(true);
      expect(p.unsupportedNodeTypes).toEqual([]);
    }

    const e8266 = TARGET_PROFILES.esp8266;
    expect(e8266.adcBits).toBe(10);
    expect(e8266.adcMaxRaw).toBe(1023);
    expect(e8266.runtimeEngine).toBe("esp8266_arduino");
    expect(e8266.isEsp8266).toBe(true);
    expect(e8266.wifiHeader).toBe("<ESP8266WiFi.h>");
    expect(e8266.hasRtos).toBe(false);
    expect(e8266.hasBle).toBe(false);
    expect(e8266.hasInternalTempSensor).toBe(false);
    expect(e8266.bleName).toBeNull();
    expect(e8266.unsupportedNodeTypes).toEqual(["ble_notify", "rtos_task"]);
  });

  it("enforces UART, Modbus, LEDC, core count, and deep-sleep API per board", () => {
    expect(TARGET_PROFILES.esp32.coreCount).toBe(2);
    expect(TARGET_PROFILES.esp32.uartPorts).toEqual([1, 2]);
    expect(TARGET_PROFILES.esp32.modbusSerial).toBe("Serial2");
    expect(TARGET_PROFILES.esp32.ledcMaxChannels).toBe(16);
    expect(TARGET_PROFILES.esp32.sleepWakeApi).toBe("ext0");

    expect(TARGET_PROFILES.esp32s3.coreCount).toBe(2);
    expect(TARGET_PROFILES.esp32s3.uartPorts).toEqual([1, 2]);
    expect(TARGET_PROFILES.esp32s3.modbusSerial).toBe("Serial2");
    expect(TARGET_PROFILES.esp32s3.ledcMaxChannels).toBe(8);
    expect(TARGET_PROFILES.esp32s3.sleepWakeApi).toBe("ext0");
    expect(TARGET_PROFILES.esp32s3.hasUsbNative).toBe(true);

    expect(TARGET_PROFILES.esp32c3.coreCount).toBe(1);
    expect(TARGET_PROFILES.esp32c3.uartPorts).toEqual([1]);
    expect(TARGET_PROFILES.esp32c3.uartPorts).not.toContain(2);
    expect(TARGET_PROFILES.esp32c3.modbusSerial).toBe("Serial1");
    expect(TARGET_PROFILES.esp32c3.ledcMaxChannels).toBe(6);
    expect(TARGET_PROFILES.esp32c3.sleepWakeApi).toBe("gpio_wakeup");
    expect(TARGET_PROFILES.esp32c3.wakePins).toEqual([0, 1, 2, 3, 4, 5]);

    expect(TARGET_PROFILES.esp32c6.coreCount).toBe(1);
    expect(TARGET_PROFILES.esp32c6.uartPorts).toEqual([1]);
    expect(TARGET_PROFILES.esp32c6.uartPorts).not.toContain(2);
    expect(TARGET_PROFILES.esp32c6.modbusSerial).toBe("Serial1");
    expect(TARGET_PROFILES.esp32c6.ledcMaxChannels).toBe(6);
    expect(TARGET_PROFILES.esp32c6.sleepWakeApi).toBe("gpio_wakeup");
    expect(TARGET_PROFILES.esp32c6.wakePins).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(TARGET_PROFILES.esp32c6.hasWifi6).toBe(true);
    expect(TARGET_PROFILES.esp32c6.hasIeee802154).toBe(true);
    expect(TARGET_PROFILES.esp32c6.adc2Pins).toEqual([]);

    expect(TARGET_PROFILES.esp8266.coreCount).toBe(1);
    expect(TARGET_PROFILES.esp8266.uartPorts).toEqual([]);
    expect(TARGET_PROFILES.esp8266.modbusSerial).toBe("SoftwareSerial");
    expect(TARGET_PROFILES.esp8266.ledcMaxChannels).toBeNull();
    expect(TARGET_PROFILES.esp8266.sleepWakeApi).toBe("gpio16_rst");
    expect(TARGET_PROFILES.esp8266.wakePins).toEqual([]);
  });

  it("ensures zero default pins collide with forbidden flash or native USB pins", () => {
    for (const id of ALL_TARGETS) {
      const p = TARGET_PROFILES[id];
      const d = p.defaultPins;
      const numericDefaults = [
        d.gpioIn,
        d.gpioOut,
        d.adc,
        d.pwm,
        d.i2cSda,
        d.i2cScl,
        d.uartRx,
        d.uartTx,
        d.modbusRx,
        d.modbusTx,
        d.modbusDe,
        d.spiClk,
        d.spiMiso,
        d.spiMosi,
        d.spiCs,
        d.loraCs,
        d.loraRst,
        d.loraIrq,
        ...(d.deepSleepWake !== null ? [d.deepSleepWake] : []),
      ];

      for (const pin of numericDefaults) {
        expect(p.forbiddenFlashPins, `${id}: default pin ${pin} hits SPI flash`).not.toContain(pin);
        expect(p.usbPins, `${id}: default pin ${pin} hits native USB`).not.toContain(pin);
      }

      // ADC default must be in ADC1 (Wi-Fi safe)
      expect(p.adc1Pins, `${id}: default ADC pin ${d.adc} must be ADC1`).toContain(d.adc);

      // Deep-sleep wake pin default must be valid for the chip
      if (d.deepSleepWake !== null) {
        expect(p.wakePins, `${id}: default wake pin ${d.deepSleepWake} invalid`).toContain(
          d.deepSleepWake,
        );
      }

      // Bus pin pairs must be distinct
      expect(d.i2cSda).not.toBe(d.i2cScl);
      expect(d.uartRx).not.toBe(d.uartTx);
      expect(d.modbusRx).not.toBe(d.modbusTx);
      expect(new Set([d.loraCs, d.loraRst, d.loraIrq]).size).toBe(3);
    }
  });

  it("avoids strapping traps on S3/C6 defaults and avoids GPIO16 PWM/IRQ traps on ESP8266", () => {
    for (const id of ["esp32s3", "esp32c6"] as const) {
      const p = TARGET_PROFILES[id];
      const d = p.defaultPins;
      for (const pin of [
        d.gpioIn,
        d.gpioOut,
        d.adc,
        d.pwm,
        d.i2cSda,
        d.i2cScl,
        d.uartRx,
        d.uartTx,
        d.loraCs,
        d.loraRst,
        d.loraIrq,
      ]) {
        expect(p.strappingPins, `${id}: default pin ${pin} hits strapping pin`).not.toContain(pin);
      }
    }

    const e8266 = TARGET_PROFILES.esp8266.defaultPins;
    expect(e8266.adc).toBe(17);
    expect(e8266.pwm).not.toBe(16);
    expect(e8266.loraIrq).not.toBe(16);
    expect(e8266.deepSleepWake).toBeNull();
  });
});
