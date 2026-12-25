export interface I2cDriverEmit {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
}

export function emitI2cDriver(
  cleanId: string,
  sensorType: string,
  addr: number,
  key: string
): I2cDriverEmit {
  const model = sensorType.toLowerCase();
  const addrHex = `0x${addr.toString(16).toUpperCase().padStart(2, "0")}`;

  if (model === "bmp280") {
    const customKey = key !== "temperature" && key !== "pressure";
    const jsonFmt = customKey
      ? `{\\"sensor\\":\\"bmp280\\",\\"${key}\\":%.2f,\\"temperature\\":%.2f,\\"pressure\\":%.2f,\\"addr\\":\\"${addrHex}\\"}`
      : `{\\"sensor\\":\\"bmp280\\",\\"temperature\\":%.2f,\\"pressure\\":%.2f,\\"addr\\":\\"${addrHex}\\"}`;
    const jsonArgs = customKey ? `i2cVal_${cleanId}, tempC, pressHpa` : `tempC, pressHpa`;
    return {
      headers: ["#include <Adafruit_BMP280.h>"],
      globals: [
        `Adafruit_BMP280 bmp_${cleanId};`,
        `bool i2cReady_${cleanId} = false;`,
        `float i2cVal_${cleanId} = 0.0f;`,
        `float i2cPress_${cleanId} = 0.0f;`,
        `char i2cJson_${cleanId}[160] = "{}";`,
      ],
      setup: [
        `  i2cReady_${cleanId} = bmp_${cleanId}.begin(${addrHex});`,
        `  if (!i2cReady_${cleanId}) {`,
        `    Serial.println("[I2C] BMP280 (${cleanId}) not found at ${addrHex}!");`,
        `  } else {`,
        `    bmp_${cleanId}.setSampling(Adafruit_BMP280::MODE_NORMAL, Adafruit_BMP280::SAMPLING_X2, Adafruit_BMP280::SAMPLING_X16, Adafruit_BMP280::FILTER_X16, Adafruit_BMP280::STANDBY_MS_500);`,
        `    Serial.println("[I2C] BMP280 (${cleanId}) initialized at ${addrHex}");`,
        `  }`,
      ],
      functions: [
        `bool pollI2cSensor_${cleanId}() {`,
        `  if (!i2cReady_${cleanId}) {`,
        `    i2cReady_${cleanId} = bmp_${cleanId}.begin(${addrHex});`,
        `    if (!i2cReady_${cleanId}) return false;`,
        `  }`,
        `  float tempC = bmp_${cleanId}.readTemperature();`,
        `  float pressHpa = bmp_${cleanId}.readPressure() / 100.0f;`,
        `  if (isnan(tempC) || isnan(pressHpa)) {`,
        `    Serial.println("[I2C] BMP280 (${cleanId}) returned NaN reading");`,
        `    return false;`,
        `  }`,
        `  i2cVal_${cleanId} = ${key === "pressure" ? "pressHpa" : "tempC"};`,
        `  i2cPress_${cleanId} = pressHpa;`,
        `  snprintf(i2cJson_${cleanId}, sizeof(i2cJson_${cleanId}), "${jsonFmt}", ${jsonArgs});`,
        `  Serial.printf("[I2C] BMP280 ${cleanId}: temp=%.2f C, press=%.2f hPa -> %s\\n", tempC, pressHpa, i2cJson_${cleanId});`,
        `  return true;`,
        `}\n`,
      ],
    };
  }

  if (model === "bmp388") {
    const customKey = key !== "temperature" && key !== "pressure";
    const jsonFmt = customKey
      ? `{\\"sensor\\":\\"bmp388\\",\\"${key}\\":%.2f,\\"temperature\\":%.2f,\\"pressure\\":%.2f,\\"addr\\":\\"${addrHex}\\"}`
      : `{\\"sensor\\":\\"bmp388\\",\\"temperature\\":%.2f,\\"pressure\\":%.2f,\\"addr\\":\\"${addrHex}\\"}`;
    const jsonArgs = customKey ? `i2cVal_${cleanId}, tempC, pressHpa` : `tempC, pressHpa`;
    return {
      headers: ["#include <Adafruit_BMP3XX.h>"],
      globals: [
        `Adafruit_BMP3XX bmp3_${cleanId};`,
        `bool i2cReady_${cleanId} = false;`,
        `float i2cVal_${cleanId} = 0.0f;`,
        `float i2cPress_${cleanId} = 0.0f;`,
        `char i2cJson_${cleanId}[160] = "{}";`,
      ],
      setup: [
        `  i2cReady_${cleanId} = bmp3_${cleanId}.begin_I2C(${addrHex}, &Wire);`,
        `  if (!i2cReady_${cleanId}) {`,
        `    Serial.println("[I2C] BMP388 (${cleanId}) not found at ${addrHex}!");`,
        `  } else {`,
        `    Serial.println("[I2C] BMP388 (${cleanId}) initialized at ${addrHex}");`,
        `  }`,
      ],
      functions: [
        `bool pollI2cSensor_${cleanId}() {`,
        `  if (!i2cReady_${cleanId}) {`,
        `    i2cReady_${cleanId} = bmp3_${cleanId}.begin_I2C(${addrHex}, &Wire);`,
        `    if (!i2cReady_${cleanId}) return false;`,
        `  }`,
        `  if (!bmp3_${cleanId}.performReading()) return false;`,
        `  float tempC = (float)bmp3_${cleanId}.temperature;`,
        `  float pressHpa = (float)(bmp3_${cleanId}.pressure / 100.0);`,
        `  if (isnan(tempC) || isnan(pressHpa)) return false;`,
        `  i2cVal_${cleanId} = ${key === "pressure" ? "pressHpa" : "tempC"};`,
        `  i2cPress_${cleanId} = pressHpa;`,
        `  snprintf(i2cJson_${cleanId}, sizeof(i2cJson_${cleanId}), "${jsonFmt}", ${jsonArgs});`,
        `  Serial.printf("[I2C] BMP388 ${cleanId}: temp=%.2f C, press=%.2f hPa -> %s\\n", tempC, pressHpa, i2cJson_${cleanId});`,
        `  return true;`,
        `}\n`,
      ],
    };
  }

  if (model === "sht31") {
    const customKey = key !== "temperature" && key !== "humidity";
    const jsonFmt = customKey
      ? `{\\"sensor\\":\\"sht31\\",\\"${key}\\":%.2f,\\"temperature\\":%.2f,\\"humidity\\":%.2f,\\"addr\\":\\"${addrHex}\\"}`
      : `{\\"sensor\\":\\"sht31\\",\\"temperature\\":%.2f,\\"humidity\\":%.2f,\\"addr\\":\\"${addrHex}\\"}`;
    const jsonArgs = customKey ? `i2cVal_${cleanId}, tempC, humPct` : `tempC, humPct`;
    return {
      headers: ["#include <Adafruit_SHT31.h>"],
      globals: [
        `Adafruit_SHT31 sht31_${cleanId} = Adafruit_SHT31(&Wire);`,
        `bool i2cReady_${cleanId} = false;`,
        `float i2cVal_${cleanId} = 0.0f;`,
        `float i2cHum_${cleanId} = 0.0f;`,
        `char i2cJson_${cleanId}[160] = "{}";`,
      ],
      setup: [
        `  i2cReady_${cleanId} = sht31_${cleanId}.begin(${addrHex});`,
        `  if (!i2cReady_${cleanId}) {`,
        `    Serial.println("[I2C] SHT31 (${cleanId}) not found at ${addrHex}!");`,
        `  } else {`,
        `    Serial.println("[I2C] SHT31 (${cleanId}) initialized at ${addrHex}");`,
        `  }`,
      ],
      functions: [
        `bool pollI2cSensor_${cleanId}() {`,
        `  if (!i2cReady_${cleanId}) {`,
        `    i2cReady_${cleanId} = sht31_${cleanId}.begin(${addrHex});`,
        `    if (!i2cReady_${cleanId}) return false;`,
        `  }`,
        `  float tempC = sht31_${cleanId}.readTemperature();`,
        `  float humPct = sht31_${cleanId}.readHumidity();`,
        `  if (isnan(tempC) || isnan(humPct)) return false;`,
        `  i2cVal_${cleanId} = ${key === "humidity" ? "humPct" : "tempC"};`,
        `  i2cHum_${cleanId} = humPct;`,
        `  snprintf(i2cJson_${cleanId}, sizeof(i2cJson_${cleanId}), "${jsonFmt}", ${jsonArgs});`,
        `  Serial.printf("[I2C] SHT31 ${cleanId}: temp=%.2f C, hum=%.2f %% -> %s\\n", tempC, humPct, i2cJson_${cleanId});`,
        `  return true;`,
        `}\n`,
      ],
    };
  }

  if (model === "dht22") {
    return {
      headers: [],
      globals: [
        `float i2cVal_${cleanId} = 0.0f;`,
        `float i2cHum_${cleanId} = 0.0f;`,
        `char i2cJson_${cleanId}[160] = "{}";`,
      ],
      setup: [
        `  Serial.println("[I2C] AM2320/DHT22 (${cleanId}) configured on Wire at ${addrHex}");`,
      ],
      functions: [
        `bool pollI2cSensor_${cleanId}() {`,
        `  Wire.beginTransmission((uint8_t)${addrHex});`,
        `  Wire.endTransmission();`,
        `  delay(2);`,
        `  Wire.beginTransmission((uint8_t)${addrHex});`,
        `  Wire.write((uint8_t)0x03);`,
        `  Wire.write((uint8_t)0x00);`,
        `  Wire.write((uint8_t)0x04);`,
        `  if (Wire.endTransmission() != 0) return false;`,
        `  delay(2);`,
        `  if (Wire.requestFrom((uint8_t)${addrHex}, (uint8_t)8) < 8) return false;`,
        `  uint8_t buf[8];`,
        `  for (int i = 0; i < 8; i++) buf[i] = (uint8_t)Wire.read();`,
        `  if (buf[0] != 0x03 || buf[1] != 0x04) return false;`,
        `  float humPct = (float)(((uint16_t)buf[2] << 8) | buf[3]) / 10.0f;`,
        `  uint16_t rawTemp = (uint16_t)(((uint16_t)(buf[4] & 0x7F) << 8) | buf[5]);`,
        `  float tempC = (float)rawTemp / 10.0f;`,
        `  if (buf[4] & 0x80) tempC = -tempC;`,
        `  i2cVal_${cleanId} = ${key === "humidity" ? "humPct" : "tempC"};`,
        `  i2cHum_${cleanId} = humPct;`,
        `  snprintf(i2cJson_${cleanId}, sizeof(i2cJson_${cleanId}), "{\\"sensor\\":\\"dht22\\",\\"temperature\\":%.2f,\\"humidity\\":%.2f,\\"addr\\":\\"${addrHex}\\"}", tempC, humPct);`,
        `  Serial.printf("[I2C] AM2320 ${cleanId}: temp=%.2f C, hum=%.2f %% -> %s\\n", tempC, humPct, i2cJson_${cleanId});`,
        `  return true;`,
        `}\n`,
      ],
    };
  }

  if (model === "mpu6050") {
    return {
      headers: ["#include <Adafruit_MPU6050.h>", "#include <Adafruit_Sensor.h>"],
      globals: [
        `Adafruit_MPU6050 mpu_${cleanId};`,
        `bool i2cReady_${cleanId} = false;`,
        `float i2cVal_${cleanId} = 0.0f;`,
        `char i2cJson_${cleanId}[160] = "{}";`,
      ],
      setup: [
        `  i2cReady_${cleanId} = mpu_${cleanId}.begin(${addrHex}, &Wire);`,
        `  if (!i2cReady_${cleanId}) {`,
        `    Serial.println("[I2C] MPU6050 (${cleanId}) not found at ${addrHex}!");`,
        `  } else {`,
        `    Serial.println("[I2C] MPU6050 (${cleanId}) initialized at ${addrHex}");`,
        `  }`,
      ],
      functions: [
        `bool pollI2cSensor_${cleanId}() {`,
        `  if (!i2cReady_${cleanId}) {`,
        `    i2cReady_${cleanId} = mpu_${cleanId}.begin(${addrHex}, &Wire);`,
        `    if (!i2cReady_${cleanId}) return false;`,
        `  }`,
        `  sensors_event_t a, g, temp;`,
        `  mpu_${cleanId}.getEvent(&a, &g, &temp);`,
        `  float accMag = sqrtf(a.acceleration.x * a.acceleration.x + a.acceleration.y * a.acceleration.y + a.acceleration.z * a.acceleration.z);`,
        `  i2cVal_${cleanId} = ${key === "temperature" ? "temp.temperature" : "accMag"};`,
        `  snprintf(i2cJson_${cleanId}, sizeof(i2cJson_${cleanId}), "{\\"sensor\\":\\"mpu6050\\",\\"accel_x\\":%.2f,\\"accel_y\\":%.2f,\\"accel_z\\":%.2f,\\"temp\\":%.2f,\\"addr\\":\\"${addrHex}\\"}", a.acceleration.x, a.acceleration.y, a.acceleration.z, temp.temperature);`,
        `  Serial.printf("[I2C] MPU6050 ${cleanId}: mag=%.2f -> %s\\n", i2cVal_${cleanId}, i2cJson_${cleanId});`,
        `  return true;`,
        `}\n`,
      ],
    };
  }

  if (model === "ina219") {
    return {
      headers: ["#include <Adafruit_INA219.h>"],
      globals: [
        `Adafruit_INA219 ina219_${cleanId}(${addrHex});`,
        `bool i2cReady_${cleanId} = false;`,
        `float i2cVal_${cleanId} = 0.0f;`,
        `float i2cCurrent_${cleanId} = 0.0f;`,
        `char i2cJson_${cleanId}[160] = "{}";`,
      ],
      setup: [
        `  i2cReady_${cleanId} = ina219_${cleanId}.begin(&Wire);`,
        `  if (!i2cReady_${cleanId}) {`,
        `    Serial.println("[I2C] INA219 (${cleanId}) not found at ${addrHex}!");`,
        `  } else {`,
        `    Serial.println("[I2C] INA219 (${cleanId}) initialized at ${addrHex}");`,
        `  }`,
      ],
      functions: [
        `bool pollI2cSensor_${cleanId}() {`,
        `  if (!i2cReady_${cleanId}) {`,
        `    i2cReady_${cleanId} = ina219_${cleanId}.begin(&Wire);`,
        `    if (!i2cReady_${cleanId}) return false;`,
        `  }`,
        `  float busV = ina219_${cleanId}.getBusVoltage_V();`,
        `  float currMa = ina219_${cleanId}.getCurrent_mA();`,
        `  if (isnan(busV) || isnan(currMa)) return false;`,
        `  i2cVal_${cleanId} = ${key === "current" ? "currMa" : "busV"};`,
        `  i2cCurrent_${cleanId} = currMa;`,
        `  snprintf(i2cJson_${cleanId}, sizeof(i2cJson_${cleanId}), "{\\"sensor\\":\\"ina219\\",\\"bus_v\\":%.2f,\\"current_ma\\":%.2f,\\"addr\\":\\"${addrHex}\\"}", busV, currMa);`,
        `  Serial.printf("[I2C] INA219 ${cleanId}: V=%.2f, I=%.2f mA -> %s\\n", busV, currMa, i2cJson_${cleanId});`,
        `  return true;`,
        `}\n`,
      ],
    };
  }

  if (model === "vl53l0x") {
    return {
      headers: ["#include <Adafruit_VL53L0X.h>"],
      globals: [
        `Adafruit_VL53L0X lox_${cleanId};`,
        `bool i2cReady_${cleanId} = false;`,
        `float i2cVal_${cleanId} = 0.0f;`,
        `char i2cJson_${cleanId}[160] = "{}";`,
      ],
      setup: [
        `  i2cReady_${cleanId} = lox_${cleanId}.begin(${addrHex}, false, &Wire);`,
        `  if (!i2cReady_${cleanId}) {`,
        `    Serial.println("[I2C] VL53L0X (${cleanId}) not found at ${addrHex}!");`,
        `  } else {`,
        `    Serial.println("[I2C] VL53L0X (${cleanId}) initialized at ${addrHex}");`,
        `  }`,
      ],
      functions: [
        `bool pollI2cSensor_${cleanId}() {`,
        `  if (!i2cReady_${cleanId}) {`,
        `    i2cReady_${cleanId} = lox_${cleanId}.begin(${addrHex}, false, &Wire);`,
        `    if (!i2cReady_${cleanId}) return false;`,
        `  }`,
        `  VL53L0X_RangingMeasurementData_t measure;`,
        `  lox_${cleanId}.rangingTest(&measure, false);`,
        `  if (measure.RangeStatus == 4) return false;`,
        `  i2cVal_${cleanId} = (float)measure.RangeMilliMeter;`,
        `  snprintf(i2cJson_${cleanId}, sizeof(i2cJson_${cleanId}), "{\\"sensor\\":\\"vl53l0x\\",\\"distance_mm\\":%.0f,\\"addr\\":\\"${addrHex}\\"}", i2cVal_${cleanId});`,
        `  Serial.printf("[I2C] VL53L0X ${cleanId}: %.0f mm -> %s\\n", i2cVal_${cleanId}, i2cJson_${cleanId});`,
        `  return true;`,
        `}\n`,
      ],
    };
  }

  // Raw Wire fallback for generic I2C sensor addresses
  return {
    headers: [],
    globals: [
      `float i2cVal_${cleanId} = 0.0f;`,
      `char i2cJson_${cleanId}[160] = "{}";`,
    ],
    setup: [
      `  Serial.println("[I2C] Generic Wire sensor (${cleanId}) ready at ${addrHex}");`,
    ],
    functions: [
      `bool pollI2cSensor_${cleanId}() {`,
      `  if (Wire.requestFrom((uint8_t)${addrHex}, (uint8_t)2) < 2) return false;`,
      `  uint8_t hi = (uint8_t)Wire.read();`,
      `  uint8_t lo = (uint8_t)Wire.read();`,
      `  i2cVal_${cleanId} = (float)(((uint16_t)hi << 8) | lo);`,
      `  snprintf(i2cJson_${cleanId}, sizeof(i2cJson_${cleanId}), "{\\"sensor\\":\\"${model}\\",\\"${key}\\":%.2f,\\"addr\\":\\"${addrHex}\\"}", i2cVal_${cleanId});`,
      `  Serial.printf("[I2C] Raw ${cleanId}: %.2f -> %s\\n", i2cVal_${cleanId}, i2cJson_${cleanId});`,
      `  return true;`,
      `}\n`,
    ],
  };
}
