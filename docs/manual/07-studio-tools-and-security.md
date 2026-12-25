# Chapter 7: Organizing, Sharing & Protecting Projects

Embedded Flow Studio gives you practical tools to keep complex projects tidy, share designs safely without leaking passwords, roll back mistakes, and protect finished wiring on the factory floor.

---

## Saving Encrypted Project Files (`.eflow`)

When you save a flow with **File → Save** (`Ctrl+S` / `Command-S`) or **Save As...** (`Ctrl+Shift+S` / `Shift-Command-S`), Embedded Flow Studio stores your project inside a protected `.eflow` file.

- Your Wi-Fi passwords, MQTT credentials, and block layout stay encrypted on disk using a key tied to your computer.
- If a saved `.eflow` file is altered outside the app, Embedded Flow Studio refuses to open it and warns you immediately.
- Reopen recent files quickly from **File → Recent Flows**.

---

## Tidying Large Flows with Subflows (`.esubflow`)

When a project grows beyond six or eight blocks, group related blocks into a single clean **Subflow** card:

1. Hold `Shift` and drag a box around two or more connected blocks on the canvas.
2. Click **Group into Subflow** in the purple banner at the top of the canvas.
3. Type a clear name (for example `Moisture Conditioning`) and click **Group Nodes**.
4. Embedded Flow Studio collapses those blocks into one compact Subflow block with automatic input and output ports.
5. Double-click or click **Inspect** on a Subflow to open the read-only **Subflow Inspector**, or click **Ungroup** to expand the blocks back onto the main canvas.

---

## Browsing and Sharing Flow Templates

Click **Flow Templates** in the top toolbar (or **File → Templates Library...**) to open the **Curated Hardware Template Library**.

![Curated Hardware Template Library in Light mode](images/templates-light.png)

*Filter curated templates by industry, target board, or search keywords, and scrub passwords automatically with Share Current Flow.*

- **Load a Template:** Filter by category (**All**, **Industrial**, **Agriculture**, **Long-Range Mesh**, **Healthcare**), pick a target board (**All Silicon Targets**, **ESP32**, **RP2040**), and click **Load Template**.
- **Share Safely (`Share Current Flow`):** Click **Share Current Flow** in the top-right of the window, enter a template name, and save the `.json` export. Embedded Flow Studio automatically strips Wi-Fi passwords, MQTT credentials, TLS certificates, and OTA passcodes before saving—and displays how many sensitive fields were removed.

---

## Time Machine & Version History

Every time you save a flow, Embedded Flow Studio keeps an automatic checkpoint in your local version history. Click **Version History** in the top toolbar to open **Flow Version History & Time Machine**:

1. Click **Snapshot Canvas** anytime before trying a big change to save a named checkpoint (for example `Before pump relay change`).
2. Click any checkpoint on the left to compare it side by side with your current canvas—showing **added**, **removed**, and **modified** blocks.
3. Click **Restore** to roll your canvas back to that checkpoint, or **Export** to save that older snapshot as its own `.eflow` file.

---

## Multi-Device Topology Studio (`.etopology`)

If your system uses several boards talking to one another (such as outdoor sensor nodes sending data to an indoor Wi-Fi gateway), click **Multi-Device Topology** in the top toolbar:

- Click **Add MCU** to place another board card (`ESP32`, `RP2040`, or `STM32`) and choose its role.
- Review communication links between boards (**ESP-NOW**, **MQTT**, **UART**, **LoRa**, or **Modbus**).
- Click **Edit Flow** on any board card to load its individual flow onto the main canvas.
- Click **Validate** to verify inter-board link compatibility, or **Export** / **Import** `.etopology` system bundles.

---

## AI Flow Synthesizer & Hardware Advisor

Click the **AI Hardware Advisor** sparkle icon in the top toolbar for built-in guidance in plain English:

- **Flow Generator tab:** Describe what you want to build (or click one of the **Quick Examples**), click **Generate**, review the preview blocks, and choose **Append to Canvas** or **Replace Canvas Flow**.
- **Hardware & Pin Advisor tab:** Ask pin-safety questions (such as `Can I use GPIO 12 for relay output?` or `Why is ADC2 reading zero when Wi-Fi is connected?`). The advisor replies with a risk level (`CRITICAL RISK`, `WARNING`, or `INFO`), a plain explanation, and clickable safe pin alternatives.

---

## Protecting Wiring with Flow Lock (Parameter Mode)

Before handing a programmed device or workstation to operators, click **Flow Lock** (padlock icon) to freeze the canvas structure while allowing approved edits:

1. Enter a **New PIN** (at least 4 characters) and confirm it under **Confirm PIN**.
2. Pick which settings operators may still edit under **Editable Operational Fields**: **Wi-Fi SSID**, **Wi-Fi Password**, **MQTT Topics**, **MQTT Broker Host**, **Setpoint & Thresholds**, **Timer Intervals**, **Modbus Polling Cadence**, and **Modbus Server IP**.
3. Click **Lock Flow**. While locked, blocks cannot be moved, wired, or deleted; click **Unlock** anytime and enter your supervisor PIN to resume full editing.

---

## Reviewing the Signed Audit Trail

Click **Audit Trail** (shield icon) in the top toolbar to inspect a tamper-evident history of important events (`Flash Operations`, `Flow Saves`, `Health Diagnostics`, `Flow Lock State`, and `CLI Invocations`). Filter entries using the event dropdown, click **Verify** to check every signature (`Integrity Verified (0 Tampered)`), or click **Export Signed Log** to save a `.jsonl` record.
