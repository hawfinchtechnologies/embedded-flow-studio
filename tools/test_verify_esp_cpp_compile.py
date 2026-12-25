import os
import tempfile
import unittest
from pathlib import Path

import verify_esp_cpp_compile as verifier


class TestVerifyEspCppCompile(unittest.TestCase):
    def test_strict_cpp_compile_rejects_serial2_and_ext0_on_c3_and_c6(self) -> None:
        compiler = verifier.find_cpp_compiler()
        self.assertIsNotNone(compiler, "Expected a C++ compiler (clang++/g++/ziglang)")
        assert compiler is not None

        base_tmp = os.environ.get("KIROCREW_SCRATCH")
        with tempfile.TemporaryDirectory(dir=base_tmp if base_tmp and os.path.isdir(base_tmp) else None) as tmp:
            work = Path(tmp)
            inc = work / "inc"
            verifier.write_mock_headers(inc)

            bad_serial2 = "#include <Arduino.h>\nvoid setup(){ Serial2.begin(9600); }\nvoid loop(){}\n"
            ok_c3, err_c3 = verifier.compile_sketch_strict(compiler, inc, "esp32c3", bad_serial2, work, "bad_c3")
            self.assertFalse(ok_c3, "Serial2 must fail strict C++ compile on esp32c3")
            self.assertIn("Serial2", err_c3)

            bad_ext0 = "#include <Arduino.h>\n#include <esp_sleep.h>\nvoid setup(){ esp_sleep_enable_ext0_wakeup(1, 0); }\nvoid loop(){}\n"
            ok_c6, err_c6 = verifier.compile_sketch_strict(compiler, inc, "esp32c6", bad_ext0, work, "bad_c6")
            self.assertFalse(ok_c6, "ext0 must fail strict C++ compile on esp32c6")
            self.assertIn("esp_sleep_enable_ext0_wakeup", err_c6)

            good_c6 = (
                "#include <Arduino.h>\n#include <esp_sleep.h>\n"
                "void setup(){ Serial1.begin(9600, SERIAL_8N1, 22, 23); "
                "esp_deep_sleep_enable_gpio_wakeup(1ULL << 2, ESP_GPIO_WAKEUP_GPIO_LOW); }\nvoid loop(){}\n"
            )
            ok_good, err_good = verifier.compile_sketch_strict(compiler, inc, "esp32c6", good_c6, work, "good_c6")
            self.assertTrue(ok_good, f"Expected valid C6 sketch to compile, got: {err_good}")

    def test_strict_cpp_compile_rejects_esp32_symbols_on_esp8266(self) -> None:
        compiler = verifier.find_cpp_compiler()
        self.assertIsNotNone(compiler, "Expected a C++ compiler (clang++/g++/ziglang)")
        assert compiler is not None

        base_tmp = os.environ.get("KIROCREW_SCRATCH")
        with tempfile.TemporaryDirectory(dir=base_tmp if base_tmp and os.path.isdir(base_tmp) else None) as tmp:
            work = Path(tmp)
            inc = work / "esp8266_inc"
            verifier.write_esp8266_mock_headers(inc)

            bad_cases = [
                ("bad_wifi_h", "#include <WiFi.h>\nvoid setup(){}\nvoid loop(){}\n"),
                ("bad_ledc", "#include <Arduino.h>\nvoid setup(){ ledcAttach(14, 1000, 10); }\nvoid loop(){}\n"),
                ("bad_file_append", '#include <SD.h>\nvoid setup(){ File f = SD.open("/a", FILE_APPEND); (void)f; }\nvoid loop(){}\n'),
                ("bad_temp", "#include <Arduino.h>\nvoid setup(){ float t = temperatureRead(); (void)t; }\nvoid loop(){}\n"),
            ]
            for name, src in bad_cases:
                ok, _err = verifier.compile_sketch_strict(compiler, inc, "esp8266", src, work, name)
                self.assertFalse(ok, f"{name} must fail strict C++ compile under ESP8266 mock headers")

            good_esp8266 = (
                "#include <Arduino.h>\n#include <ESP8266WiFi.h>\n#include <SD.h>\n"
                'void setup(){ WiFi.persistent(false); analogWriteFreq(1000); File f = SD.open("/a", FILE_WRITE); (void)f; }\n'
                "void loop(){}\n"
            )
            ok_good, err_good = verifier.compile_sketch_strict(compiler, inc, "esp8266", good_esp8266, work, "good_8266")
            self.assertTrue(ok_good, f"Expected valid ESP8266 sketch to compile, got: {err_good}")


if __name__ == "__main__":
    unittest.main()
