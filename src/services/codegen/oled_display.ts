import type { FlowNode } from "../../types/graph";
import { escapeCString } from "./utils";

export interface OledDisplaySection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
}

export function sanitizeOledId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateOledDisplaySection(nodes: FlowNode[]): OledDisplaySection {
  const headers = new Set<string>();
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];

  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [] };
  }

  headers.add("#include <Wire.h>");
  headers.add("#include <Adafruit_GFX.h>");
  headers.add("#include <Adafruit_SSD1306.h>");

  nodes.forEach((n) => {
    const cleanId = sanitizeOledId(n.id);
    const addr = n.data.i2cAddr ?? 0x3c;
    const title = escapeCString(n.data.displayTitle || "System Status");
    const flip = Boolean(n.data.flipDisplay);
    const showBar = n.data.showProgressBar ?? true;

    globals.push(
      `// --- OLED Display: ${cleanId} (0x${addr.toString(16).toUpperCase()}) ---`,
      `Adafruit_SSD1306 display_${cleanId}(128, 64, &Wire, -1);`,
      `char oledLine1_${cleanId}[32] = "";`,
      `char oledLine2_${cleanId}[32] = "";`,
      `float oledProgress_${cleanId} = 0.0f;`,
      `bool oledDirty_${cleanId} = false;`,
      `static unsigned long lastOledRender_${cleanId} = 0;`
    );

    setup.push(
      `  // Initialize SSD1306 OLED Display ${cleanId}`,
      `  if (!display_${cleanId}.begin(SSD1306_SWITCHCAPVCC, 0x${addr.toString(16).toUpperCase()})) {`,
      `    Serial.println("[OLED] Display initialization failed!");`,
      `  } else {`,
      flip ? `    display_${cleanId}.setRotation(2);` : `    display_${cleanId}.setRotation(0);`,
      `    display_${cleanId}.clearDisplay();`,
      `    display_${cleanId}.setTextSize(1);`,
      `    display_${cleanId}.setTextColor(SSD1306_WHITE);`,
      `    display_${cleanId}.setCursor(0, 0);`,
      `    display_${cleanId}.println("${title}");`,
      `    display_${cleanId}.display();`,
      `    Serial.println("[OLED] Display ready at 0x${addr.toString(16).toUpperCase()}");`,
      `  }`
    );

    functions.push(
      `void renderOled_${cleanId}() {`,
      `  display_${cleanId}.clearDisplay();`,
      `  display_${cleanId}.setTextSize(1);`,
      `  display_${cleanId}.setTextColor(SSD1306_WHITE);`,
      `  display_${cleanId}.setCursor(0, 0);`,
      `  display_${cleanId}.println("${title}");`,
      `  display_${cleanId}.drawFastHLine(0, 10, 128, SSD1306_WHITE);`,
      `  display_${cleanId}.setCursor(0, 16);`,
      `  display_${cleanId}.println(oledLine1_${cleanId});`,
      `  display_${cleanId}.setCursor(0, 32);`,
      `  display_${cleanId}.println(oledLine2_${cleanId});`,
      ...(showBar
        ? [
            `  display_${cleanId}.drawRect(0, 54, 128, 8, SSD1306_WHITE);`,
            `  int barW = (int)(constrain(oledProgress_${cleanId}, 0.0f, 1.0f) * 124.0f);`,
            `  display_${cleanId}.fillRect(2, 56, barW, 4, SSD1306_WHITE);`,
          ]
        : []),
      `  display_${cleanId}.display();`,
      `}`,
      ``,
      `void setOledLine1_${cleanId}(const char* text) {`,
      `  if (!text) return;`,
      `  strncpy(oledLine1_${cleanId}, text, sizeof(oledLine1_${cleanId}) - 1);`,
      `  oledLine1_${cleanId}[sizeof(oledLine1_${cleanId}) - 1] = '\\0';`,
      `  oledDirty_${cleanId} = true;`,
      `}`,
      ``,
      `void setOledLine2_${cleanId}(const char* text) {`,
      `  if (!text) return;`,
      `  strncpy(oledLine2_${cleanId}, text, sizeof(oledLine2_${cleanId}) - 1);`,
      `  oledLine2_${cleanId}[sizeof(oledLine2_${cleanId}) - 1] = '\\0';`,
      `  oledDirty_${cleanId} = true;`,
      `}`,
      ``,
      `void setOledProgress_${cleanId}(float p) {`,
      `  oledProgress_${cleanId} = constrain(p, 0.0f, 1.0f);`,
      `  oledDirty_${cleanId} = true;`,
      `}`,
      ``,
      `void flushOled_${cleanId}(unsigned long now) {`,
      `  if (!oledDirty_${cleanId}) return;`,
      `  if (lastOledRender_${cleanId} != 0 && (now - lastOledRender_${cleanId} < 50)) return;`,
      `  oledDirty_${cleanId} = false;`,
      `  lastOledRender_${cleanId} = now;`,
      `  renderOled_${cleanId}();`,
      `}\n`
    );
  });

  return {
    headers: Array.from(headers),
    globals,
    setup,
    functions,
  };
}
