import type { FlowNode } from "../../types/graph";
import { getTargetProfile, type TargetProfile } from "./target_profile";
import { escapeCString } from "./utils";

export interface UartSection {
  headers: string[];
  globals: string[];
  setup: string[];
  functions: string[];
}

export function sanitizeUartId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function parseUartDelimiter(raw?: string): {
  isNewlineMode: boolean;
  rxCharLiteral: string;
  txPrintLiteral: string;
} {
  const val = raw ?? "\n";
  if (val === "" || val === "\n" || val === "\\n" || val === "\r\n" || val === "\\r\\n") {
    return { isNewlineMode: true, rxCharLiteral: "'\\n'", txPrintLiteral: '"\\n"' };
  }
  if (val === "\r" || val === "\\r") {
    return { isNewlineMode: false, rxCharLiteral: "'\\r'", txPrintLiteral: '"\\r"' };
  }
  if (val === "\t" || val === "\\t") {
    return { isNewlineMode: false, rxCharLiteral: "'\\t'", txPrintLiteral: '"\\t"' };
  }
  const ch = val[0];
  const code = ch.charCodeAt(0);
  let escapedChar = ch;
  if (ch === "\\") escapedChar = "\\\\";
  else if (ch === "'") escapedChar = "\\'";
  else if (code < 0x20 || code >= 0x7f) {
    escapedChar = `\\x${code.toString(16).padStart(2, "0")}`;
  }
  return {
    isNewlineMode: false,
    rxCharLiteral: `'${escapedChar}'`,
    txPrintLiteral: `"${escapeCString(val)}"`,
  };
}

export function generateUartSection(
  nodes: FlowNode[],
  profileInput?: TargetProfile
): UartSection {
  const headers = new Set<string>();
  const globals: string[] = [];
  const setup: string[] = [];
  const functions: string[] = [];

  if (nodes.length === 0) {
    return { headers: [], globals: [], setup: [], functions: [] };
  }

  const profile = profileInput ?? getTargetProfile("esp32");
  if (profile.isEsp8266) {
    headers.add("#include <SoftwareSerial.h>");
  } else if (profile.runtimeEngine !== "generic_arduino") {
    headers.add("#include <HardwareSerial.h>");
  }

  nodes.forEach((n) => {
    const cleanId = sanitizeUartId(n.id);
    const requestedPort = n.data.uartPort ?? profile.defaultPins.uartPort;
    const port =
      profile.uartPorts.length > 0 && !profile.uartPorts.includes(requestedPort)
        ? profile.uartPorts[0]
        : requestedPort;
    const baud = n.data.baudRate ?? (profile.isEsp8266 ? 9600 : 115200);
    const rx = n.data.rxPin ?? profile.defaultPins.uartRx;
    const tx = n.data.txPin ?? profile.defaultPins.uartTx;
    const uartMode = String(n.data.uartMode ?? "rxtx").toLowerCase();
    const txEnabled = uartMode !== "rx";
    const rxEnabled = uartMode !== "tx";
    const delim = parseUartDelimiter(n.data.delimiter);

    if (profile.isEsp8266) {
      globals.push(
        `// --- SoftwareSerial UART: ${cleanId} (RX:${rx}, TX:${tx}, Mode: ${uartMode.toUpperCase()}) ---`,
        `SoftwareSerial SerialPort_${cleanId}(${rx}, ${tx});`,
        `char uartRxBuf_${cleanId}[128];`,
        `uint8_t uartRxIdx_${cleanId} = 0;`,
        `char uartLastLine_${cleanId}[128] = "";`
      );
      setup.push(
        `  // Initialize ESP8266 SoftwareSerial ${cleanId} on pins RX:${rx}, TX:${tx}`,
        `  SerialPort_${cleanId}.begin(${baud});`,
        `  Serial.println("[UART] SoftwareSerial initialized at ${baud} baud (${uartMode.toUpperCase()})");`
      );
    } else if (profile.runtimeEngine === "generic_arduino") {
      globals.push(
        `// --- Hardware UART: ${cleanId} (Serial${port}, Mode: ${uartMode.toUpperCase()}) ---`,
        `#if defined(HAVE_HWSERIAL${port}) || defined(ARDUINO_ARCH_RP2040)`,
        `#define SerialPort_${cleanId} Serial${port}`,
        `#else`,
        `#define SerialPort_${cleanId} Serial`,
        `#endif`,
        `char uartRxBuf_${cleanId}[128];`,
        `uint8_t uartRxIdx_${cleanId} = 0;`,
        `char uartLastLine_${cleanId}[128] = "";`
      );
      setup.push(
        `  // Initialize Hardware UART ${cleanId} on Serial${port}`,
        `  SerialPort_${cleanId}.begin(${baud});`,
        `  Serial.println("[UART] Serial${port} initialized at ${baud} baud (${uartMode.toUpperCase()})");`
      );
    } else {
      globals.push(
        `// --- Hardware UART: ${cleanId} (Serial${port}, Mode: ${uartMode.toUpperCase()}) ---`,
        `HardwareSerial SerialPort_${cleanId}(${port});`,
        `char uartRxBuf_${cleanId}[128];`,
        `uint8_t uartRxIdx_${cleanId} = 0;`,
        `char uartLastLine_${cleanId}[128] = "";`
      );

      setup.push(
        `  // Initialize Hardware UART ${cleanId} on pins RX:${rx}, TX:${tx}`,
        `  SerialPort_${cleanId}.begin(${baud}, SERIAL_8N1, ${rx}, ${tx});`,
        `  Serial.println("[UART] Serial${port} initialized at ${baud} baud (${uartMode.toUpperCase()})");`
      );
    }

    if (!txEnabled) {
      functions.push(
        `void sendUart_${cleanId}(const char* msg) {`,
        `  (void)msg;`,
        `  Serial.println("[UART] Node configured RX-only; TX skipped.");`,
        `}`
      );
    } else if (delim.isNewlineMode) {
      functions.push(
        `void sendUart_${cleanId}(const char* msg) {`,
        `  if (!msg) return;`,
        `  SerialPort_${cleanId}.println(msg);`,
        `}`
      );
    } else {
      functions.push(
        `void sendUart_${cleanId}(const char* msg) {`,
        `  if (!msg) return;`,
        `  SerialPort_${cleanId}.print(msg);`,
        `  SerialPort_${cleanId}.print(${delim.txPrintLiteral});`,
        `}`
      );
    }

    functions.push(``);

    if (!rxEnabled) {
      functions.push(
        `bool pollUartRx_${cleanId}() {`,
        `  return false;`,
        `}\n`
      );
    } else {
      const rxDelimCond = delim.isNewlineMode
        ? `c == '\\n' || c == '\\r'`
        : `c == ${delim.rxCharLiteral}`;
      functions.push(
        `bool pollUartRx_${cleanId}() {`,
        `  bool lineReady = false;`,
        `  while (SerialPort_${cleanId}.available()) {`,
        `    char c = (char)SerialPort_${cleanId}.read();`,
        `    if (${rxDelimCond}) {`,
        `      if (uartRxIdx_${cleanId} > 0) {`,
        `        uartRxBuf_${cleanId}[uartRxIdx_${cleanId}] = '\\0';`,
        `        strncpy(uartLastLine_${cleanId}, uartRxBuf_${cleanId}, sizeof(uartLastLine_${cleanId}) - 1);`,
        `        uartLastLine_${cleanId}[sizeof(uartLastLine_${cleanId}) - 1] = '\\0';`,
        `        uartRxIdx_${cleanId} = 0;`,
        `        lineReady = true;`,
        `        break;`,
        `      }`,
        `    } else if (uartRxIdx_${cleanId} < sizeof(uartRxBuf_${cleanId}) - 1) {`,
        `      uartRxBuf_${cleanId}[uartRxIdx_${cleanId}++] = c;`,
        `    } else {`,
        `      uartRxIdx_${cleanId} = 0; // overflow safety reset`,
        `    }`,
        `  }`,
        `  return lineReady;`,
        `}\n`
      );
    }
  });

  return {
    headers: Array.from(headers),
    globals,
    setup,
    functions,
  };
}
