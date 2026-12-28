import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  generateFirmware,
  generateEsp32Firmware,
  buildSketchZip,
  buildZipArchive,
  sanitizeZipEntryName,
  crc32,
  type CodegenLayout,
} from "../services/codegen";
import { CodeExportModal } from "../components/codegen/CodeExportModal";
import type { FlowGraph } from "../types/graph";

const ALL_TARGETS = ["esp32", "esp32s3", "esp32c3", "esp32c6", "esp8266", "rp2040", "stm32f401"];

function minimalGpioGraph(targetId: string): FlowGraph {
  return {
    targetId,
    nodes: [
      { id: "in1", type: "gpio_in", position: { x: 0, y: 0 }, data: { label: "Btn", pull: "up" } },
      { id: "out1", type: "gpio_out", position: { x: 200, y: 0 }, data: { label: "LED" } },
    ],
    edges: [{ id: "e1", source: "in1", target: "out1" }],
  };
}

function richWifiMqttGraph(targetId: string): FlowGraph {
  return {
    targetId,
    nodes: [
      { id: "w1", type: "wifi", position: { x: 0, y: 0 }, data: { ssid: "SuperSecretSSID", password: "SuperSecretPassword!" } },
      { id: "in1", type: "gpio_in", position: { x: 0, y: 100 }, data: { label: "Door", pull: "up" } },
      { id: "out1", type: "gpio_out", position: { x: 200, y: 100 }, data: { label: "Relay" } },
      { id: "pub1", type: "mqtt_pub", position: { x: 200, y: 0 }, data: { broker: "broker.private.local", port: 1883, topic: "factory/door" } },
      { id: "sub1", type: "mqtt_sub", position: { x: 0, y: 200 }, data: { broker: "broker.private.local", port: 1883, topic: "factory/cmd" } },
      { id: "i2c1", type: "i2c_sensor", position: { x: 400, y: 0 }, data: { sensorType: "bmp280", i2cAddr: 0x76 } },
    ],
    edges: [{ id: "e1", source: "in1", target: "pub1" }],
  };
}

describe("Modular Firmware Codegen", () => {
  it("emits deterministic modular .ino + .h files across all 7 supported targets", () => {
    for (const targetId of ALL_TARGETS) {
      const graph = minimalGpioGraph(targetId);
      const first = generateFirmware(graph, { obfuscateSecrets: true });
      const second = generateFirmware(graph, { obfuscateSecrets: true });

      expect(first.layout).toBe("modular");
      expect(first.filename).toBe("embedded_flow_studio.ino");
      expect(first.files).toEqual(second.files);

      const paths = first.files.map((f) => f.path);
      expect(paths[0]).toBe("embedded_flow_studio.ino");
      expect(paths).toContain("pins.h");
      expect(first.sourceCode).toContain('#include "pins.h"');

      for (const file of first.files) {
        if (file.path.endsWith(".h")) {
          expect(file.content).toContain("#pragma once");
        }
        expect(file.lineCount).toBeGreaterThan(0);
      }
    }
  });

  it("omits unused optional header modules for minimal GPIO flows", () => {
    const res = generateFirmware(minimalGpioGraph("rp2040"));
    const paths = res.files.map((f) => f.path);
    expect(paths).toContain("embedded_flow_studio.ino");
    expect(paths).toContain("pins.h");
    expect(paths).not.toContain("secrets.h");
    expect(paths).not.toContain("network.h");
    expect(paths).not.toContain("protocols.h");
    expect(paths).not.toContain("tasks.h");
  });

  it("masks secrets strictly inside secrets.h with zero plaintext leaks across all files", () => {
    const res = generateFirmware(richWifiMqttGraph("esp32"), { obfuscateSecrets: true });
    const byPath = new Map(res.files.map((f) => [f.path, f.content]));

    expect(byPath.has("secrets.h")).toBe(true);
    expect(byPath.has("network.h")).toBe(true);
    expect(byPath.has("protocols.h")).toBe(true);
    expect(byPath.has("tasks.h")).toBe(true);

    const secretsContent = byPath.get("secrets.h")!;
    expect(secretsContent).toContain("OBF_WIFI_SSID");
    expect(secretsContent).toContain("OBF_WIFI_PASS");
    expect(secretsContent).toContain("OBF_MQTT_BROKER");
    expect(secretsContent).toContain("deobfuscateSecret");

    for (const file of res.files) {
      expect(file.content).not.toContain("SuperSecretSSID");
      expect(file.content).not.toContain("SuperSecretPassword!");
      expect(file.content).not.toContain("broker.private.local");
    }
  });

  it("supports single-file layout fallback and keeps generateEsp32Firmware alias", () => {
    const single = generateFirmware(richWifiMqttGraph("esp32"), { layout: "single" });
    expect(single.layout).toBe("single");
    expect(single.files).toHaveLength(1);
    expect(single.files[0].path).toBe("embedded_flow_studio.ino");
    expect(single.sourceCode).toContain("void setup()");
    expect(single.sourceCode).toContain("OBF_WIFI_SSID");
    expect(single.sourceCode).not.toContain('#include "pins.h"');

    const alias = generateEsp32Firmware(minimalGpioGraph("esp32"), { layout: "modular" });
    expect(alias.layout).toBe("modular");
    expect(alias.files.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps unsupported-target #error guard as a single .ino file", () => {
    const res = generateFirmware({
      targetId: "rp2040",
      nodes: [{ id: "w1", type: "wifi", position: { x: 0, y: 0 }, data: {} }],
      edges: [],
    });
    expect(res.layout).toBe("single");
    expect(res.files).toHaveLength(1);
    expect(res.sourceCode).toContain("#error");
  });
});

describe("Zero-Dependency ZIP Writer", () => {
  it("computes standard CRC32 and produces a valid STORE ZIP header structure", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);

    const generated = generateFirmware(richWifiMqttGraph("esp32"));
    const zipBytes = buildSketchZip(generated, "my_sketch");
    const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);

    // Local file header signature (PK\x03\x04)
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // EOCD signature at tail (PK\x05\x06)
    expect(view.getUint32(zipBytes.length - 22, true)).toBe(0x06054b50);
    const entryCount = view.getUint16(zipBytes.length - 12, true);
    expect(entryCount).toBe(generated.files.length + 1); // + README.md

    const text = new TextDecoder().decode(zipBytes);
    expect(text).toContain("my_sketch/embedded_flow_studio.ino");
    expect(text).toContain("my_sketch/pins.h");
    expect(text).toContain("my_sketch/secrets.h");
    expect(text).toContain("my_sketch/README.md");
  });

  it("rejects path traversal, slashes, disallowed extensions, and OS reserved names", () => {
    const badNames = ["../evil.h", "sub/a.h", "sub\\a.h", ".hidden.h", "evil.exe", "CON.h", "nul.ino", "a:b.h", ""];
    for (const bad of badNames) {
      expect(() => sanitizeZipEntryName(bad)).toThrow();
    }
    expect(() => buildZipArchive([{ name: "../escape.h", content: "x" }])).toThrow();
    expect(() => buildSketchZip(generateFirmware(minimalGpioGraph("esp32")), "../bad")).toThrow();
    expect(() => buildSketchZip(generateFirmware(minimalGpioGraph("esp32")), "NUL")).toThrow();
  });
});

describe("CodeExportModal modular UI", () => {
  beforeEach(() => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  it("renders file tree, switches active file, toggles layout, and copies files", () => {
    const generated = generateFirmware(richWifiMqttGraph("esp32"));
    const onToggleLayout = vi.fn<(layout: CodegenLayout) => void>();

    render(
      <CodeExportModal
        isOpen={true}
        onClose={vi.fn()}
        generatedCode={generated}
        targetId="esp32"
        onToggleLayout={onToggleLayout}
      />
    );

    expect(screen.getByRole("listbox", { name: "Generated sketch files" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /pins\.h/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /secrets\.h/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("option", { name: /secrets\.h/i }));
    expect(screen.getByText(/OBF_WIFI_SSID/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Copy File/i }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("OBF_WIFI_SSID"));

    fireEvent.click(screen.getByRole("button", { name: /Copy All/i }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("// ===== FILE: pins.h ====="));

    fireEvent.click(screen.getByRole("button", { name: /Single File/i }));
    expect(onToggleLayout).toHaveBeenCalledWith("single");
  });
});
