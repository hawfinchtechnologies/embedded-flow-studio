"""Accurate ESP8266 Arduino Core 3.x mock C++ headers for strict compile checks.

Deliberately OMITS all ESP32-only headers (<WiFi.h>, <WebServer.h>, <ESPmDNS.h>,
<HTTPUpdate.h>, <esp_now.h>, <esp_wifi.h>, <esp_sleep.h>, <HardwareSerial.h>,
<BLEDevice.h>, <freertos/*>) and ESP32-only symbols (ledcAttach, ledcSetup,
ledcWrite, analogSetPinAttenuation, INPUT_PULLDOWN, temperatureRead,
ESP.getChipModel, Serial2, FILE_APPEND, portMUX_TYPE) so any cross-chip leak
fails strict C++17 compilation immediately.
"""
from __future__ import annotations

from pathlib import Path

ESP8266_MOCK_HEADERS: dict[str, str] = {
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
#include <ctime>
#include <string>

#define PROGMEM
#define IRAM_ATTR
#define HEX 16
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define INPUT_PULLDOWN_16 4
#define LOW 0
#define HIGH 1
#define A0 17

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

class SerialPortClass : public Stream {
public:
  explicit operator bool() const { return true; }
  void begin(unsigned long) {}
  void flush() {}
  void print(const char*) {}
  void print(char) {}
  void println(const char* = "") {}
  void printf(const char*, ...) {}
};
extern SerialPortClass Serial;

struct Esp8266Class {
  uint32_t getFreeHeap() { return 42000; }
  uint32_t getCpuFreqMHz() { return 80; }
  uint32_t getChipId() { return 0x123456; }
  String getResetReason() { return "Deep-Sleep Wake"; }
  uint64_t deepSleepMax() { return 12600ULL * 1000000ULL; }
  void deepSleep(uint64_t) {}
};
extern Esp8266Class ESP;

inline unsigned long millis() { return 0; }
inline void delay(unsigned long) {}
inline void delayMicroseconds(unsigned int) {}
inline void pinMode(int, int) {}
inline int digitalRead(int) { return 0; }
inline void digitalWrite(int, int) {}
inline int analogRead(int) { return 0; }
inline void analogWrite(int, int) {}
inline void analogWriteFreq(uint32_t) {}
inline void analogWriteResolution(int) {}
inline void noInterrupts() {}
inline void interrupts() {}
inline void configTime(long, int, const char*, const char* = nullptr) {}
inline long random(long maxv) { return maxv > 0 ? 1 : 0; }
template <typename T> inline T constrain(T x, T a, T b) { return x < a ? a : (x > b ? b : x); }
template <typename T> inline T min(T a, T b) { return a < b ? a : b; }
template <typename T> inline T max(T a, T b) { return a > b ? a : b; }
""",
    "ESP8266WiFi.h": r"""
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
  WiFiClient accept() { return WiFiClient(); }
};
struct ESP8266WiFiClass {
  void persistent(bool) {}
  void mode(int) {}
  void begin(const char*, const char*) {}
  void disconnect(bool = false) {}
  void reconnect() {}
  void forceSleepBegin() {}
  void forceSleepWake() {}
  int status() { return WL_CONNECTED; }
  IPAddress localIP() { return IPAddress(); }
  String macAddress() { return "5C:CF:7F:00:00:01"; }
  int RSSI() { return -55; }
};
extern ESP8266WiFiClass WiFi;
""",
    "WiFiClient.h": "#pragma once\n#include <ESP8266WiFi.h>\n",
    "WiFiServer.h": "#pragma once\n#include <ESP8266WiFi.h>\n",
    "WiFiClientSecureBearSSL.h": r"""
#pragma once
#include <ESP8266WiFi.h>
namespace BearSSL {
  class X509List {
  public:
    explicit X509List(const char*) {}
  };
  class PrivateKey {
  public:
    explicit PrivateKey(const char*) {}
  };
  class WiFiClientSecure : public ::WiFiClient {
  public:
    void setBufferSizes(uint16_t, uint16_t) {}
    void setTrustAnchors(const X509List*) {}
    void setClientRSACert(const X509List*, const PrivateKey*) {}
    void setInsecure() {}
  };
}
""",
    "ESP8266WebServer.h": "#pragma once\n#include <Arduino.h>\nclass ESP8266WebServer { public: explicit ESP8266WebServer(int = 80) {} void on(const char*, void (*)()) {} void begin() {} void handleClient() {} void send(int, const char*, const String&) {} bool hasArg(const char*) { return false; } String arg(const char*) { return \"\"; } };\n",
    "ESP8266mDNS.h": "#pragma once\nstruct MDNSResponder { bool begin(const char*) { return true; } void update() {} };\nextern MDNSResponder MDNS;\n",
    "ESP8266httpUpdate.h": "#pragma once\n#include <ESP8266WiFi.h>\nenum t_httpUpdate_return { HTTP_UPDATE_FAILED = 0, HTTP_UPDATE_NO_UPDATES = 1, HTTP_UPDATE_OK = 2 };\nstruct ESP8266HTTPUpdate { t_httpUpdate_return update(WiFiClient&, const char*) { return HTTP_UPDATE_OK; } int getLastError() { return 0; } String getLastErrorString() { return \"\"; } };\nextern ESP8266HTTPUpdate ESPhttpUpdate;\n",
    "espnow.h": r"""
#pragma once
#include <cstdint>
#define ESP_NOW_ROLE_CONTROLLER 1
#define ESP_NOW_ROLE_SLAVE 2
#define ESP_NOW_ROLE_COMBO 3
inline int esp_now_init() { return 0; }
inline int esp_now_set_self_role(uint8_t) { return 0; }
inline int esp_now_register_send_cb(void (*)(uint8_t*, uint8_t)) { return 0; }
inline int esp_now_register_recv_cb(void (*)(uint8_t*, uint8_t*, uint8_t)) { return 0; }
inline int esp_now_add_peer(uint8_t*, uint8_t, uint8_t, uint8_t*, uint8_t) { return 0; }
inline int esp_now_send(uint8_t*, uint8_t*, int) { return 0; }
""",
    "user_interface.h": "#pragma once\n#include <stdint.h>\nbool wifi_set_channel(uint8_t);\n",
    "SoftwareSerial.h": r"""
#pragma once
#include <Arduino.h>
class SoftwareSerial : public Stream {
public:
  SoftwareSerial(int, int) {}
  void begin(uint32_t) {}
  void print(const char*) {}
  void println(const char*) {}
};
""",
    "PubSubClient.h": r"""
#pragma once
#include <ESP8266WiFi.h>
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
    "ModbusMaster.h": "#pragma once\n#include <Arduino.h>\nclass ModbusMaster { public: static constexpr uint8_t ku8MBSuccess = 0; void begin(uint8_t, Stream&) {} void preTransmission(void (*)()) {} void postTransmission(void (*)()) {} uint8_t readHoldingRegisters(uint16_t, uint16_t) { return 0; } uint8_t readInputRegisters(uint16_t, uint16_t) { return 0; } uint8_t writeSingleRegister(uint16_t, uint16_t) { return 0; } uint16_t getResponseBuffer(uint8_t) { return 0; } };\n",
    "SPI.h": "#pragma once\nstruct SPIClass { void begin() {} };\nextern SPIClass SPI;\n",
    "LoRa.h": "#pragma once\n#include <SPI.h>\nstruct LoRaClass { void setPins(int, int, int) {} bool begin(double) { return true; } void setSpreadingFactor(int) {} void setSignalBandwidth(double) {} void setCodingRate4(int) {} void setTxPower(int) {} void beginPacket() {} void print(const char*) {} void endPacket() {} int parsePacket() { return 0; } int available() { return 0; } int read() { return 0; } int packetRssi() { return -60; } float packetSnr() { return 8.0f; } };\nextern LoRaClass LoRa;\n",
    "FS.h": "#pragma once\n#include <cstdint>\n#define FILE_WRITE \"w\"\nclass File { public: explicit operator bool() const { return true; } size_t size() const { return 0; } void close() {} void println(const char*) {} void printf(const char*, ...) {} };\n",
    "SD.h": "#pragma once\n#include <FS.h>\nstruct SDClass { bool begin(int) { return true; } File open(const char*, const char*) { return File(); } bool exists(const char*) { return false; } bool remove(const char*) { return true; } bool rename(const char*, const char*) { return true; } };\nextern SDClass SD;\n",
    "ArduinoOTA.h": "#pragma once\nusing ota_error_t = unsigned int;\nstruct ArduinoOTAClass { void setPort(uint16_t) {} void setPassword(const char*) {} void onStart(void (*)()) {} void onProgress(void (*)(unsigned int, unsigned int)) {} void onEnd(void (*)()) {} void onError(void (*)(ota_error_t)) {} void begin() {} void handle() {} };\nextern ArduinoOTAClass ArduinoOTA;\n",
}


def write_esp8266_mock_headers(include_dir: Path) -> None:
    for rel, content in ESP8266_MOCK_HEADERS.items():
        dest = include_dir / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(content.lstrip(), encoding="utf-8")
