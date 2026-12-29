# Embedded Flow Studio — User Manual

**Published by Hawfinch Technologies Private Limited** · Licensed under the Apache License, Version 2.0

Welcome to the complete manual for **Embedded Flow Studio**. This guide shows you how to design, test, and install programs on small electronics boards by connecting visual blocks—without writing code from scratch.

[Download Latest Installers](downloads.md){ .md-button .md-button--primary }
[Download Printable User Manual (PDF)](assets/Embedded-Flow-Studio-User-Manual.pdf){ .md-button }

---

## How Embedded Flow Studio Works

Every project follows three clear steps from screen to hardware:

<svg viewBox="0 0 760 148" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Three-step workflow: Draw, Test, Upload">
  <rect x="1" y="1" width="758" height="146" rx="14" fill="#F5F5F7" stroke="#E5E5EA" stroke-width="1.5"/>
  <rect x="24" y="22" width="204" height="104" rx="12" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.2"/>
  <circle cx="50" cy="48" r="13" fill="#0071E3"/>
  <text x="50" y="53" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">1</text>
  <text x="72" y="53" font-family="sans-serif" font-size="15" font-weight="700" fill="#1D1D1F">Draw</text>
  <text x="38" y="80" font-family="sans-serif" font-size="11.5" fill="#515154">Drag blocks onto the canvas</text>
  <text x="38" y="98" font-family="sans-serif" font-size="11.5" fill="#515154">and connect them with wires.</text>
  <text x="38" y="115" font-family="sans-serif" font-size="10.5" fill="#6E6E73">Example: Button → Filter → LED</text>
  <path d="M236 74 L268 74" stroke="#0071E3" stroke-width="2.5" stroke-linecap="round"/>
  <polygon points="268,68 278,74 268,80" fill="#0071E3"/>
  <rect x="282" y="22" width="204" height="104" rx="12" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.2"/>
  <circle cx="308" cy="48" r="13" fill="#16A34A"/>
  <text x="308" y="53" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">2</text>
  <text x="330" y="53" font-family="sans-serif" font-size="15" font-weight="700" fill="#1D1D1F">Test</text>
  <text x="296" y="80" font-family="sans-serif" font-size="11.5" fill="#515154">Click Validate and Simulate Flow</text>
  <text x="296" y="98" font-family="sans-serif" font-size="11.5" fill="#515154">to catch mistakes on screen.</text>
  <text x="296" y="115" font-family="sans-serif" font-size="10.5" fill="#6E6E73">No hardware plugged in yet</text>
  <path d="M494 74 L526 74" stroke="#0071E3" stroke-width="2.5" stroke-linecap="round"/>
  <polygon points="526,68 536,74 526,80" fill="#0071E3"/>
  <rect x="540" y="22" width="196" height="104" rx="12" fill="#FFFFFF" stroke="#D2D2D7" stroke-width="1.2"/>
  <circle cx="566" cy="48" r="13" fill="#7C3AED"/>
  <text x="566" y="53" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">3</text>
  <text x="588" y="53" font-family="sans-serif" font-size="15" font-weight="700" fill="#1D1D1F">Upload</text>
  <text x="554" y="80" font-family="sans-serif" font-size="11.5" fill="#515154">Plug in a USB cable, click Flash,</text>
  <text x="554" y="98" font-family="sans-serif" font-size="11.5" fill="#515154">and watch live board readings.</text>
  <text x="554" y="115" font-family="sans-serif" font-size="10.5" fill="#6E6E73">ESP32 · S3/C3/C6 · ESP8266 · RP2040 · STM32</text>
</svg>

---

## Chapters in This Manual

| Chapter | Title | What You Will Learn |
|---|---|---|
| **Chapter 1** | [Welcome & Setup](manual/01-welcome-and-setup.md) | Choose a board, install the app, and prepare USB drivers and the board compiler. |
| **Chapter 2** | [Tour of the Workspace](manual/02-workspace-tour.md) | Learn every toolbar button, menu item, panel, and the 4 wire colors. |
| **Chapter 3** | [Hands-On Examples](manual/03-hands-on-examples.md) | Build 4 complete projects step by step, from a warning light to a factory meter. |
| **Chapter 4** | [Testing Before You Plug In](manual/04-simulation-and-validation.md) | Check pin rules with **Validate** and watch signals move with **Simulate Flow**. |
| **Chapter 5** | [Uploading & Reading Live Data](manual/05-uploading-and-monitoring.md) | Inspect generated code, upload firmware, and read live charts and serial text. |
| **Chapter 6** | [Complete Block Reference](manual/06-block-reference.md) | Look up all 35 built-in blocks, 6 starter presets, and 10 project templates. |
| **Chapter 7** | [Organizing, Sharing & Protecting Projects](manual/07-studio-tools-and-security.md) | Use Subflows, Templates, Time Machine history, Topology, AI Advisor, PIN Lock, and Audit Logs. |
| **Chapter 8** | [Boards, Safe Pins & Preferences](manual/08-hardware-and-preferences.md) | Check safe pins for each board, configure Studio Preferences, and run command-line checks. |
| **Chapter 9** | [Troubleshooting & Glossary](manual/09-troubleshooting-and-glossary.md) | Fix common USB, upload, and wiring problems, plus plain-English definitions. |

---

## How to Read This Manual

Throughout this guide, formatting helps you spot actions immediately:

- **Bold text** names a button, menu, tab, or screen area you click, such as **Flash** or **File → Save**.
- `Monospace text` shows pin numbers, file names, typed values, or terminal commands, such as `GPIO 34` or `115200`.
- Colored boxes highlight important tips, notes, and hardware warnings before you wire a circuit.

!!! tip "Start with Chapter 3 if the app is already set up"
    If you have already installed Embedded Flow Studio and `arduino-cli`, jump straight to [Chapter 3: Hands-On Examples](manual/03-hands-on-examples.md) to build your first working flow in five minutes.

---

## Exporting & Sharing Sketches

Click **Firmware Code** in the top toolbar to inspect the generated sketch before uploading.

- **Modular Sketch (default):** Splits your project into a clean sketch folder with `embedded_flow_studio.ino` and focused header files (`pins.h`, `secrets.h`, `network.h`, `sensors.h`, `protocols.h`, `tasks.h`)—only the files needed by your blocks are included. Click any file in the left **Sketch Folder** pane to view it, copy a single file with **Copy File**, or copy everything with **Copy All**.
- **Single File:** Toggle to **Single File** to view and copy the entire sketch as one combined `.ino` file.
- **Download .zip:** Saves a ready-to-open `embedded_flow_studio.zip` folder containing your sketch files and a `README.md` setup guide. Extract the archive and open `embedded_flow_studio.ino` in Arduino IDE to compile or share your project.

---

## Keyboard Shortcuts

| Action | Windows / Linux | macOS |
|---|---|---|
| Create a new blank flow | `Ctrl + N` | `Command-N` |
| Open a saved `.eflow` file | `Ctrl + O` | `Command-O` |
| Save the current flow | `Ctrl + S` | `Command-S` |
| Save the flow under a new name | `Ctrl + Shift + S` | `Shift-Command-S` |
| Select multiple blocks to group into a Subflow | `Shift + Drag` | `Shift + Drag` |
| Remove the selected block or wire | `Delete` | `Delete` |
| Close any open dialog window | `Esc` | `Esc` |
