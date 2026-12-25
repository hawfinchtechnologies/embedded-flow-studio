"""Chip-accurate Arduino-ESP32 Core 3.x mock C++ headers for strict compile checks.

Intentionally omits Serial2, ESP_SLEEP_WAKEUP_EXT0, and esp_sleep_enable_ext0_wakeup
when CONFIG_IDF_TARGET_ESP32C3 or CONFIG_IDF_TARGET_ESP32C6 is defined so any
cross-chip symbol leak fails C++17 compilation immediately.
"""
from __future__ import annotations

from pathlib import Path

MOCK_HEADERS: dict[str, str] = {
    "Arduino.h": r"""
#pragma once
#include <cstdint>
#include <cstddef>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#ifdef _WIN32
#define strcasecmp _stricmp
#else
#include <strings.h>
#endif
#include <cmath>
using std::isnan;
#include <string>

#define PROGMEM
#define IRAM_ATTR
#define HEX 16
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define INPUT_PULLDOWN 3
#define LOW 0
#define HIGH 1
#define SERIAL_8N1 0x800001c
#define ADC_0db 0
#define ADC_2_5db 1
#define ADC_6db 2
#define ADC_11db 3

using byte = uint8_t;

class String {
  std::string s_;
public:
  String() = default;
  String(const char* p) : s_(p ? p : "") {}
  String(const std::string& s) : s_(s) {}
  explicit String(int v, int base = 10) : s_(base == 16 ? "beef" : std::to_string(v)) {}
  explicit String(unsigned long v) : s_(std::to_string(v)) {}
  explicit String(uint32_t v) : s_(std::to_string(v)) {}
  explicit String(float v, unsigned int = 2) : s_(std::to_string(v)) {}
  void reserve(size_t n) { s_.reserve(n); }
  const char* c_str() const { return s_.c_str(); }
  size_t length() const { return s_.size(); }
  String& operator+=(char c) { s_.push_back(c); return *this; }
  String& operator+=(const char* p) { if (p) s_ += p; return *this; }
  String& operator+=(const String& o) { s_ += o.s_; return *this; }
  friend String operator+(const String& a, const String& b) { return String(a.s_ + b.s_); }
  friend String operator+(const char* a, const String& b) { return String(std::string(a ? a : "") + b.s_); }
  friend String operator+(const String& a, const char* b) { return String(a.s_ + (b ? b : "")); }
};

class Stream {
public:
  virtual ~Stream() = default;
  virtual int available() { return 0; }
  virtual int read() { return -1; }
};

class HardwareSerial : public Stream {
public:
  explicit HardwareSerial(int = 0) {}
  explicit operator bool() const { return true; }
  void begin(unsigned long, uint32_t = SERIAL_8N1, int = -1, int = -1) {}
  void flush() {}
  void print(const char*) {}
  void print(char) {}
  void println(const char* = "") {}
  void printf(const char*, ...) {}
};

extern HardwareSerial Serial;
extern HardwareSerial Serial1;
#if !defined(CONFIG_IDF_TARGET_ESP32C3) && !defined(CONFIG_IDF_TARGET_ESP32C6)
extern HardwareSerial Serial2;
#endif

struct EspClass {
  uint32_t getFreeHeap() { return 200000; }
  uint32_t getCpuFreqMHz() { return 160; }
  const char* getChipModel() { return "ESP32"; }
};
extern EspClass ESP;

using portMUX_TYPE = int;
#define portMUX_INITIALIZER_UNLOCKED 0
inline void portENTER_CRITICAL(portMUX_TYPE*) {}
inline void portEXIT_CRITICAL(portMUX_TYPE*) {}

inline unsigned long millis() { return 0; }
inline void delay(unsigned long) {}
inline void delayMicroseconds(unsigned int) {}
inline void pinMode(int, int) {}
inline int digitalRead(int) { return 0; }
inline void digitalWrite(int, int) {}
inline int analogRead(int) { return 0; }
inline void analogSetPinAttenuation(int, int) {}
inline bool ledcAttach(int, uint32_t, uint8_t) { return true; }
inline bool ledcWrite(int, uint32_t) { return true; }
inline float temperatureRead() { return 36.5f; }
inline long random(long maxv) { return maxv > 0 ? 1 : 0; }
template <typename T> inline T constrain(T x, T a, T b) { return x < a ? a : (x > b ? b : x); }
template <typename T> inline T min(T a, T b) { return a < b ? a : b; }
template <typename T> inline T max(T a, T b) { return a > b ? a : b; }
""",
    "HardwareSerial.h": "#pragma once\n#include <Arduino.h>\n",
    "WiFi.h": r"""
#pragma once
#include <Arduino.h>
#define WL_CONNECTED 3
#define WIFI_STA 1
struct IPAddress { String toString() const { return "127.0.0.1"; } };
class WiFiClient : public Stream {
public:
  using Stream::read;
  bool connected() { return true; }
  bool connect(const char*, uint16_t) { return true; }
  void stop() {}
  size_t write(const uint8_t*, size_t n) { return n; }
  int read(uint8_t*, size_t) { return 0; }
  size_t readBytes(uint8_t*, size_t) { return 0; }
  operator bool() const { return true; }
};
class WiFiServer {
public:
  explicit WiFiServer(uint16_t = 80) {}
  void begin() {}
  WiFiClient available() { return WiFiClient(); }
  WiFiClient accept() { return WiFiClient(); }
};
struct WiFiClass {
  void mode(int) {}
  void begin(const char*, const char*) {}
  void disconnect(bool = false) {}
  void reconnect() {}
  int status() { return WL_CONNECTED; }
  IPAddress localIP() { return IPAddress(); }
  String macAddress() { return "24:6F:28:00:00:01"; }
  int RSSI() { return -50; }
};
extern WiFiClass WiFi;
""",
    "WiFiClient.h": "#pragma once\n#include <WiFi.h>\n",
    "WiFiServer.h": "#pragma once\n#include <WiFi.h>\n",
    "WiFiClientSecure.h": "#pragma once\n#include <WiFi.h>\nclass WiFiClientSecure : public WiFiClient { public: void setCACert(const char*) {} void setCertificate(const char*) {} void setPrivateKey(const char*) {} void setInsecure() {} };\n",
    "PubSubClient.h": r"""
#pragma once
#include <WiFi.h>
class PubSubClient {
public:
  explicit PubSubClient(WiFiClient&) {}
  void setServer(const char*, uint16_t) {}
  void setBufferSize(uint16_t) {}
  void setKeepAlive(uint16_t) {}
  void setCallback(void (*)(char*, byte*, unsigned int)) {}
  bool connected() { return true; }
  bool connect(const char*, const char* = nullptr, const char* = nullptr) { return true; }
  bool publish(const char*, const char*) { return true; }
  bool subscribe(const char*, uint8_t = 0) { return true; }
  void loop() {}
  int state() { return 0; }
};
""",
    "ArduinoJson.h": r"""
#pragma once
#include <Arduino.h>
struct DeserializationError { explicit operator bool() const { return false; } const char* c_str() const { return "Ok"; } };
struct JsonVariantConst {
  bool isNull() const { return false; }
  template <typename T> T as() const { return T{}; }
  JsonVariantConst operator[](const char*) const { return *this; }
};
template <size_t N> class StaticJsonDocument {
public:
  JsonVariantConst as() const { return JsonVariantConst{}; }
  JsonVariantConst operator[](const char*) const { return JsonVariantConst{}; }
};
template <size_t N> inline DeserializationError deserializeJson(StaticJsonDocument<N>&, const char*) { return {}; }
""",
    "esp_sleep.h": r"""
#pragma once
#include <cstdint>
using gpio_num_t = int;
using esp_err_t = int;
enum esp_sleep_wakeup_cause_t {
  ESP_SLEEP_WAKEUP_UNDEFINED = 0,
#if !defined(CONFIG_IDF_TARGET_ESP32C3) && !defined(CONFIG_IDF_TARGET_ESP32C6)
  ESP_SLEEP_WAKEUP_EXT0 = 2,
  ESP_SLEEP_WAKEUP_EXT1 = 3,
  ESP_SLEEP_WAKEUP_TOUCHPAD = 5,
  ESP_SLEEP_WAKEUP_ULP = 6,
#endif
  ESP_SLEEP_WAKEUP_TIMER = 4,
  ESP_SLEEP_WAKEUP_GPIO = 7,
};
inline esp_sleep_wakeup_cause_t esp_sleep_get_wakeup_cause() { return ESP_SLEEP_WAKEUP_UNDEFINED; }
inline esp_err_t esp_sleep_enable_timer_wakeup(uint64_t) { return 0; }
#if defined(CONFIG_IDF_TARGET_ESP32C3) || defined(CONFIG_IDF_TARGET_ESP32C6)
enum esp_deepsleep_gpio_wake_up_mode_t { ESP_GPIO_WAKEUP_GPIO_LOW = 0, ESP_GPIO_WAKEUP_GPIO_HIGH = 1 };
inline esp_err_t esp_deep_sleep_enable_gpio_wakeup(uint64_t, esp_deepsleep_gpio_wake_up_mode_t) { return 0; }
#else
inline esp_err_t esp_sleep_enable_ext0_wakeup(gpio_num_t, int) { return 0; }
#endif
inline void esp_deep_sleep_start() {}
inline esp_err_t esp_light_sleep_start() { return 0; }
""",
    "freertos/FreeRTOS.h": "#pragma once\n#include <cstdint>\nusing TickType_t = uint32_t;\nusing BaseType_t = int;\nusing UBaseType_t = unsigned int;\n#define pdMS_TO_TICKS(ms) ((TickType_t)(ms))\n#define pdTRUE 1\n#define pdFALSE 0\n",
    "freertos/task.h": "#pragma once\n#include <freertos/FreeRTOS.h>\nusing TaskHandle_t = void*;\nusing TaskFunction_t = void (*)(void*);\ninline void vTaskDelay(TickType_t) {}\ninline BaseType_t xTaskCreatePinnedToCore(TaskFunction_t, const char*, uint32_t, void*, UBaseType_t, TaskHandle_t*, BaseType_t) { return pdTRUE; }\n",
    "freertos/timers.h": "#pragma once\n#include <freertos/FreeRTOS.h>\nusing TimerHandle_t = void*;\nusing TimerCallbackFunction_t = void (*)(TimerHandle_t);\ninline TimerHandle_t xTimerCreate(const char*, TickType_t, UBaseType_t, void*, TimerCallbackFunction_t) { return nullptr; }\ninline BaseType_t xTimerStart(TimerHandle_t, TickType_t) { return pdTRUE; }\ninline BaseType_t xTimerStop(TimerHandle_t, TickType_t) { return pdTRUE; }\n",
    "WebServer.h": "#pragma once\n#include <Arduino.h>\nclass WebServer { public: explicit WebServer(int = 80) {} void on(const char*, void (*)()) {} void begin() {} void handleClient() {} void send(int, const char*, const String&) {} bool hasArg(const char*) { return false; } String arg(const char*) { return \"\"; } };\n",
    "ESPmDNS.h": "#pragma once\nstruct MDNSClass { bool begin(const char*) { return true; } };\nextern MDNSClass MDNS;\n",
    "esp_now.h": r"""
#pragma once
#include <cstdint>
#define ESP_OK 0
#define ESP_NOW_SEND_SUCCESS 0
using esp_now_send_status_t = int;
struct esp_now_recv_info_t { uint8_t src_addr[6]; };
struct esp_now_peer_info_t { uint8_t peer_addr[6]; uint8_t channel; bool encrypt; };
inline int esp_now_init() { return ESP_OK; }
inline int esp_now_register_send_cb(void (*)(const uint8_t*, esp_now_send_status_t)) { return ESP_OK; }
inline int esp_now_register_recv_cb(void (*)(const esp_now_recv_info_t*, const uint8_t*, int)) { return ESP_OK; }
inline bool esp_now_is_peer_exist(const uint8_t*) { return false; }
inline int esp_now_add_peer(const esp_now_peer_info_t*) { return ESP_OK; }
inline int esp_now_send(const uint8_t*, const uint8_t*, size_t) { return ESP_OK; }
""",
    "esp_wifi.h": "#pragma once\n#include <cstdint>\n#define WIFI_SECOND_CHAN_NONE 0\ninline int esp_wifi_set_channel(uint8_t, int) { return 0; }\n",
    "Wire.h": "#pragma once\n#include <cstdint>\nstruct TwoWire { void begin(int = -1, int = -1) {} void beginTransmission(uint8_t) {} size_t write(uint8_t) { return 1; } uint8_t endTransmission(bool = true) { return 0; } uint8_t requestFrom(uint8_t, uint8_t) { return 0; } int available() { return 0; } int read() { return 0; } };\nextern TwoWire Wire;\n",
    "Adafruit_BMP280.h": r"""
#pragma once
#include <Wire.h>
class Adafruit_BMP280 {
public:
  enum sensor_mode { MODE_NORMAL = 3 };
  enum sensor_sampling { SAMPLING_X2 = 2, SAMPLING_X16 = 5 };
  enum sensor_filter { FILTER_X16 = 4 };
  enum standby_duration { STANDBY_MS_500 = 4 };
  bool begin(uint8_t = 0x76) { return true; }
  void setSampling(sensor_mode, sensor_sampling, sensor_sampling, sensor_filter, standby_duration) {}
  float readTemperature() { return 22.0f; }
  float readPressure() { return 101325.0f; }
};
""",
    "Adafruit_GFX.h": "#pragma once\n#include <cstdint>\n",
    "Adafruit_SSD1306.h": "#pragma once\n#include <Wire.h>\n#define SSD1306_SWITCHCAPVCC 0x02\n#define SSD1306_WHITE 1\nclass Adafruit_SSD1306 { public: Adafruit_SSD1306(int, int, TwoWire*, int) {} bool begin(uint8_t, uint8_t) { return true; } void setRotation(uint8_t) {} void clearDisplay() {} void setTextSize(uint8_t) {} void setTextColor(uint16_t) {} void setCursor(int, int) {} void println(const char*) {} void drawRect(int, int, int, int, uint16_t) {} void fillRect(int, int, int, int, uint16_t) {} void drawFastHLine(int, int, int, uint16_t) {} void display() {} };\n",
    "BLEDevice.h": r"""
#pragma once
#include <Arduino.h>
class BLECharacteristic;
class BLEServer;
class BLE2902 {};
class BLEServerCallbacks { public: virtual ~BLEServerCallbacks() = default; virtual void onConnect(BLEServer*) {} virtual void onDisconnect(BLEServer*) {} };
class BLECharacteristicCallbacks { public: virtual ~BLECharacteristicCallbacks() = default; virtual void onWrite(BLECharacteristic*) {} };
class BLECharacteristic {
public:
  static constexpr uint32_t PROPERTY_READ = 1, PROPERTY_WRITE = 2, PROPERTY_NOTIFY = 4;
  void addDescriptor(BLE2902*) {}
  void setCallbacks(BLECharacteristicCallbacks*) {}
  void setValue(const char*) {}
  void notify() {}
  String getValue() { return ""; }
};
class BLEService { public: BLECharacteristic* createCharacteristic(const char*, uint32_t) { return nullptr; } void start() {} };
class BLEServer { public: void setCallbacks(BLEServerCallbacks*) {} BLEService* createService(const char*) { return nullptr; } };
class BLEAdvertising { public: void addServiceUUID(const char*) {} void setScanResponse(bool) {} void setMinPreferred(uint8_t) {} };
struct BLEDevice {
  static void init(const char*) {}
  static BLEServer* createServer() { return nullptr; }
  static BLEAdvertising* getAdvertising() { return nullptr; }
  static void startAdvertising() {}
};
""",
    "BLEServer.h": "#pragma once\n#include <BLEDevice.h>\n",
    "BLEUtils.h": "#pragma once\n#include <BLEDevice.h>\n",
    "BLE2902.h": "#pragma once\n#include <BLEDevice.h>\n",
    "ModbusMaster.h": "#pragma once\n#include <Arduino.h>\nclass ModbusMaster { public: static constexpr uint8_t ku8MBSuccess = 0; void begin(uint8_t, Stream&) {} void preTransmission(void (*)()) {} void postTransmission(void (*)()) {} uint8_t readHoldingRegisters(uint16_t, uint16_t) { return 0; } uint8_t readInputRegisters(uint16_t, uint16_t) { return 0; } uint8_t writeSingleRegister(uint16_t, uint16_t) { return 0; } uint16_t getResponseBuffer(uint8_t) { return 0; } };\n",
    "SPI.h": "#pragma once\nstruct SPIClass { void begin(int = -1, int = -1, int = -1, int = -1) {} };\nextern SPIClass SPI;\n",
    "LoRa.h": "#pragma once\n#include <SPI.h>\nstruct LoRaClass { void setPins(int, int, int) {} bool begin(double) { return true; } void setSpreadingFactor(int) {} void setSignalBandwidth(double) {} void setCodingRate4(int) {} void setTxPower(int) {} void beginPacket() {} void print(const char*) {} void endPacket() {} int parsePacket() { return 0; } int available() { return 0; } int read() { return 0; } int packetRssi() { return -60; } float packetSnr() { return 8.0f; } };\nextern LoRaClass LoRa;\n",
    "FS.h": "#pragma once\n#include <cstdint>\n#define FILE_WRITE \"w\"\n#define FILE_APPEND \"a\"\nclass File { public: explicit operator bool() const { return true; } size_t size() const { return 0; } void close() {} void println(const char*) {} void printf(const char*, ...) {} };\n",
    "SD.h": "#pragma once\n#include <FS.h>\nstruct SDClass { bool begin(int) { return true; } File open(const char*, const char*) { return File(); } bool rename(const char*, const char*) { return true; } };\nextern SDClass SD;\n",
    "ArduinoOTA.h": "#pragma once\nusing ota_error_t = unsigned int;\nstruct ArduinoOTAClass { void setPort(uint16_t) {} void setPassword(const char*) {} void onStart(void (*)()) {} void onProgress(void (*)(unsigned int, unsigned int)) {} void onEnd(void (*)()) {} void onError(void (*)(ota_error_t)) {} void begin() {} void handle() {} };\nextern ArduinoOTAClass ArduinoOTA;\n",
    "HTTPUpdate.h": "#pragma once\n#include <WiFi.h>\nenum t_httpUpdate_return { HTTP_UPDATE_FAILED = 0, HTTP_UPDATE_NO_UPDATES = 1, HTTP_UPDATE_OK = 2 };\nstruct HTTPUpdateClass { t_httpUpdate_return update(WiFiClient&, const char*) { return HTTP_UPDATE_OK; } int getLastError() { return 0; } String getLastErrorString() { return \"\"; } };\nextern HTTPUpdateClass httpUpdate;\n",
}


def write_mock_headers(include_dir: Path) -> None:
    for rel, content in MOCK_HEADERS.items():
        dest = include_dir / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(content.lstrip(), encoding="utf-8")
