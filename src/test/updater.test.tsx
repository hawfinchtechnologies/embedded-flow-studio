import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, cleanup, within } from "@testing-library/react";

const { checkMock, relaunchMock } = vi.hoisted(() => ({
  checkMock: vi.fn(),
  relaunchMock: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-updater", () => ({
  check: checkMock,
}));

vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch: relaunchMock,
}));

import { UpdateModal } from "../components/updater/UpdateModal";
import { UpdateStatusButton } from "../components/layout/UpdateStatusButton";
import { SoftwareUpdateCard } from "../components/settings/SoftwareUpdateCard";
import { useUpdaterStore } from "../store/useUpdaterStore";

function setTauriMode(enabled: boolean) {
  if (enabled) {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
  } else {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  }
}

describe("OTA Software Updater", () => {
  const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
  const confirmSpy = vi.spyOn(window, "confirm").mockImplementation(() => true);
  const promptSpy = vi.spyOn(window, "prompt").mockImplementation(() => null);

  beforeEach(async () => {
    checkMock.mockReset();
    relaunchMock.mockReset();
    alertSpy.mockClear();
    confirmSpy.mockClear();
    promptSpy.mockClear();
    setTauriMode(true);
    await useUpdaterStore.getState().resetStore();
  });

  afterEach(async () => {
    cleanup();
    setTauriMode(false);
    await useUpdaterStore.getState().resetStore();
  });

  it("displays available update, safely renders release notes, streams download progress, installs, and restarts", async () => {
    const closeMock = vi.fn().mockResolvedValue(undefined);
    const downloadAndInstallMock = vi.fn().mockImplementation(async (onEvent: (ev: unknown) => void) => {
      onEvent({ event: "Started", data: { contentLength: 2_000_000 } });
      onEvent({ event: "Progress", data: { chunkLength: 1_000_000 } });
      onEvent({ event: "Progress", data: { chunkLength: 1_000_000 } });
      onEvent({ event: "Finished" });
    });

    checkMock.mockResolvedValue({
      version: "0.7.16",
      currentVersion: "0.7.15",
      date: "2026-12-10T12:00:00Z",
      body: "- Faster flashing pipeline\n- <img src=x onerror=alert(1)> safely escaped",
      downloadAndInstall: downloadAndInstallMock,
      close: closeMock,
    });
    relaunchMock.mockResolvedValue(undefined);

    render(
      <>
        <UpdateStatusButton />
        <UpdateModal />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));

    const dialog = await screen.findByRole("dialog", { name: "Software Update" });
    expect(within(dialog).getByText("v0.7.16")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update v0.7.16 available" })).toBeInTheDocument();
    expect(within(dialog).getByText("Faster flashing pipeline")).toBeInTheDocument();
    expect(within(dialog).getByText("<img src=x onerror=alert(1)> safely escaped")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Download & Install" }));

    expect(await screen.findByText("Update Ready to Apply")).toBeInTheDocument();
    expect(downloadAndInstallMock).toHaveBeenCalledTimes(1);
    expect(closeMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Restart Now" }));
    await waitFor(() => {
      expect(relaunchMock).toHaveBeenCalledTimes(1);
    });

    expect(alertSpy).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(promptSpy).not.toHaveBeenCalled();
  });

  it("shows up-to-date message when no newer release exists", async () => {
    checkMock.mockResolvedValue(null);

    render(
      <>
        <SoftwareUpdateCard />
        <UpdateModal />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));
    expect(await screen.findByText("Embedded Flow Studio is up to date")).toBeInTheDocument();
    expect(screen.getByText("You are running the latest version.")).toBeInTheDocument();
  });

  it("performs silent startup checks without opening modal or surfacing offline errors", async () => {
    checkMock.mockResolvedValueOnce({
      version: "0.8.0",
      currentVersion: "0.7.15",
      date: "2026-12-11T00:00:00Z",
      body: "- Silent update badge test",
      downloadAndInstall: vi.fn(),
      close: vi.fn(),
    });

    render(
      <>
        <UpdateStatusButton />
        <UpdateModal />
      </>,
    );

    await act(async () => {
      await useUpdaterStore.getState().checkForUpdates({ silent: true });
    });

    expect(screen.queryByRole("dialog", { name: "Software Update" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update v0.8.0 available" })).toBeInTheDocument();

    await act(async () => {
      await useUpdaterStore.getState().resetStore();
    });
    checkMock.mockRejectedValueOnce(new Error("network connection timed out"));
    await act(async () => {
      await useUpdaterStore.getState().checkForUpdates({ silent: true });
    });
    expect(useUpdaterStore.getState().status).toBe("idle");
    expect(useUpdaterStore.getState().error).toBeNull();
    expect(useUpdaterStore.getState().isModalOpen).toBe(false);
  });

  it("sanitizes signature and network failures and supports Retry", async () => {
    checkMock
      .mockRejectedValueOnce(new Error("minisign signature verification failed for pubkey C529"))
      .mockResolvedValueOnce(null);

    render(
      <>
        <UpdateStatusButton />
        <UpdateModal />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));
    expect(
      await screen.findByText(
        "Update package verification failed. The download could not be authenticated.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/C529/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Embedded Flow Studio is up to date")).toBeInTheDocument();
  });

  it("falls back gracefully outside desktop runtime and respects Escape close rules", async () => {
    setTauriMode(false);

    render(
      <>
        <UpdateStatusButton />
        <UpdateModal />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));
    expect(await screen.findByText("Desktop Application Required")).toBeInTheDocument();
    expect(checkMock).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Software Update" })).not.toBeInTheDocument();
    });

    act(() => {
      useUpdaterStore.setState({ status: "installing", isModalOpen: true });
    });
    expect(screen.getByText("Installing verified update...")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Software Update" })).toBeInTheDocument();
  });

  it("retries restartApp without re-downloading when relaunch fails after install", async () => {
    const closeMock = vi.fn().mockResolvedValue(undefined);
    const downloadAndInstallMock = vi.fn().mockResolvedValue(undefined);
    checkMock.mockResolvedValue({
      version: "0.7.16",
      currentVersion: "0.7.15",
      date: "2026-12-10T12:00:00Z",
      body: "- Reliability update",
      downloadAndInstall: downloadAndInstallMock,
      close: closeMock,
    });
    relaunchMock
      .mockRejectedValueOnce(new Error("relaunch failed temporarily"))
      .mockResolvedValueOnce(undefined);

    render(
      <>
        <UpdateStatusButton />
        <UpdateModal />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));
    await screen.findByRole("dialog", { name: "Software Update" });

    fireEvent.click(screen.getByRole("button", { name: "Download & Install" }));
    expect(await screen.findByText("Update Ready to Apply")).toBeInTheDocument();
    expect(downloadAndInstallMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Restart Now" }));
    expect(await screen.findByText("Update Failed")).toBeInTheDocument();
    expect(useUpdaterStore.getState().errorSource).toBe("restart");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(relaunchMock).toHaveBeenCalledTimes(2);
    });
    expect(downloadAndInstallMock).toHaveBeenCalledTimes(1);
  });
});
