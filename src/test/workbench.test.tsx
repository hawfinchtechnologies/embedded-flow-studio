import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, cleanup } from "@testing-library/react";
import { App } from "../App";
import { useConfigStore } from "../store/useConfigStore";
import { useFlowStore } from "../store/useFlowStore";
import { useDialogStore } from "../store/useDialogStore";

async function renderWorkbench() {
  const utils = render(<App />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return utils;
}

function clearDialogsAndToasts() {
  const { toasts, dismissToast } = useDialogStore.getState();
  for (const toast of toasts) {
    dismissToast(toast.id);
  }
  useDialogStore.setState({ dialog: null, toasts: [] });
}

describe("Embedded Flow Studio Workbench", () => {
  const confirmSpy = vi.spyOn(window, "confirm").mockImplementation(() => true);
  const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
  const promptSpy = vi.spyOn(window, "prompt").mockImplementation(() => "native");

  beforeEach(() => {
    confirmSpy.mockClear();
    alertSpy.mockClear();
    promptSpy.mockClear();
    useConfigStore.getState().setTheme("dark");
    clearDialogsAndToasts();
  });

  afterEach(() => {
    cleanup();
    clearDialogsAndToasts();
  });

  it("renders the workbench shell with dynamic app version from package.json", async () => {
    await renderWorkbench();
    expect(screen.getByText("Embedded Flow Studio")).toBeInTheDocument();
    expect(screen.getByText(`v${__APP_VERSION__}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Flow Presets" })).toBeInTheDocument();
  });

  it("switches between Dark and Light themes cleanly", async () => {
    await renderWorkbench();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Switch to Light Mode" }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Switch to Dark Mode" }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("opens the Presets dropdown and loads a preset onto the canvas", async () => {
    await renderWorkbench();
    fireEvent.click(screen.getByRole("button", { name: "Flow Presets" }));
    expect(screen.getByText("Starter Flow Presets")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Industrial Gateway"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const nodeCount = useFlowStore.getState().nodes.length;
    expect(nodeCount).toBeGreaterThan(0);
    expect(screen.queryByText("Starter Flow Presets")).not.toBeInTheDocument();
  });

  it("switches bottom workbench drawer tabs", async () => {
    await renderWorkbench();
    expect(screen.getByText("Hardware Serial Monitor")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Dashboard/i }));
    expect(screen.getByText("Telemetry Dashboard")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Live Logs/i }));
    expect(screen.getByText("Live System Console")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Pinout$/i }));
    expect(screen.getByText("Hardware Pinout Inspector")).toBeInTheDocument();
  });

  it("opens and closes modals via button and Escape key", async () => {
    await renderWorkbench();
    fireEvent.click(screen.getByRole("button", { name: "Flow Templates" }));
    expect(screen.getByText("Curated Hardware Template Library")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByText("Curated Hardware Template Library")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Open Studio Settings" }));
    expect(screen.getByText("Studio Preferences")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByText("Studio Preferences")).not.toBeInTheDocument();
    });
  });

  it("resolves custom confirmDialog and promptDialog without calling native browser dialogs", async () => {
    await renderWorkbench();

    let confirmPromise!: Promise<boolean>;
    act(() => {
      confirmPromise = useDialogStore.getState().confirmDialog({
        title: "Reset Flow",
        message: "Clear all nodes from the canvas?",
        confirmLabel: "Clear All",
        tone: "danger",
      });
    });

    expect(await screen.findByText("Reset Flow")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear All" }));
    await expect(confirmPromise).resolves.toBe(true);

    let promptPromise!: Promise<string | null>;
    act(() => {
      promptPromise = useDialogStore.getState().promptDialog({
        title: "Name Snapshot",
        message: "Provide a label for this snapshot:",
        defaultValue: "Release v1",
        confirmLabel: "Save Tag",
      });
    });

    expect(await screen.findByText("Name Snapshot")).toBeInTheDocument();
    const input = screen.getByDisplayValue("Release v1");
    fireEvent.change(input, { target: { value: "Calibration v2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Tag" }));
    await expect(promptPromise).resolves.toBe("Calibration v2");

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(promptSpy).not.toHaveBeenCalled();
  });

  it("preserves edge handles in Firmware Code modal for Room Climate Monitor preset", async () => {
    await renderWorkbench();
    act(() => {
      useFlowStore.getState().loadSmartSensorOledHubPreset();
    });

    fireEvent.click(screen.getByRole("button", { name: "View Firmware Code" }));
    const dialog = await screen.findByRole("dialog", { name: "Target Firmware Code" });
    const preText = dialog.querySelector("pre")?.textContent ?? "";

    expect(preText).toContain("bmp_node_i2c_sensor_1.begin(0x76)");
    expect(preText).toContain("setOledLine1_node_oled_1(");
    expect(preText).toContain("setOledProgress_node_oled_1(");
    expect(preText).toContain("notifyBle_node_ble_1(i2cJson_node_i2c_sensor_1)");
    expect(preText).not.toContain("char oledBuf_node_i2c_sensor_1[32]");

    fireEvent.click(screen.getByRole("button", { name: "Close firmware modal" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Target Firmware Code" })).not.toBeInTheDocument();
    });
  });
});
