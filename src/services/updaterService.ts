import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { isTauriEnvironment } from "./tauri";

export interface UpdaterInfo {
  version: string;
  currentVersion: string;
  date?: string;
  notes: string;
}

export interface DownloadProgress {
  downloadedBytes: number;
  totalBytes: number | null;
  percentage: number | null;
}

export interface CheckUpdateResult {
  supported: boolean;
  available: boolean;
  update: UpdaterInfo | null;
}

let activeUpdate: Update | null = null;

async function closeUpdateHandle(handle: Update | null): Promise<void> {
  if (!handle || typeof handle.close !== "function") return;
  try {
    await handle.close();
  } catch {
    // Ignore cleanup errors on already-consumed handles.
  }
}

export async function clearActiveUpdate(): Promise<void> {
  const previous = activeUpdate;
  activeUpdate = null;
  await closeUpdateHandle(previous);
}

export function sanitizeUpdaterError(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "";
  const lower = raw.toLowerCase();

  if (
    lower.includes("signature") ||
    lower.includes("minisign") ||
    lower.includes("pubkey") ||
    lower.includes("public key") ||
    lower.includes("verify")
  ) {
    return "Update package verification failed. The download could not be authenticated.";
  }

  if (
    lower.includes("network") ||
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("dns") ||
    lower.includes("connect") ||
    lower.includes("fetch") ||
    lower.includes("offline") ||
    lower.includes("http") ||
    lower.includes("status")
  ) {
    return "Unable to reach the update server. Check your internet connection and try again.";
  }

  if (
    lower.includes("permission") ||
    lower.includes("denied") ||
    lower.includes("pkexec") ||
    lower.includes("elevation") ||
    lower.includes("cancelled") ||
    lower.includes("canceled")
  ) {
    return "Installation requires administrator permission or was cancelled.";
  }

  return "Software update could not be completed. Please try again later.";
}

export async function checkForAppUpdate(): Promise<CheckUpdateResult> {
  if (!isTauriEnvironment()) {
    return { supported: false, available: false, update: null };
  }

  const nextUpdate = await check();
  await clearActiveUpdate();

  if (!nextUpdate) {
    return { supported: true, available: false, update: null };
  }

  activeUpdate = nextUpdate;
  return {
    supported: true,
    available: true,
    update: {
      version: nextUpdate.version,
      currentVersion: nextUpdate.currentVersion,
      date: nextUpdate.date,
      notes: nextUpdate.body ?? "",
    },
  };
}

export async function downloadAndInstallActiveUpdate(
  onProgress: (progress: DownloadProgress) => void,
  onInstalling: () => void,
): Promise<void> {
  if (!isTauriEnvironment()) {
    throw new Error("Desktop runtime required");
  }

  let target = activeUpdate;
  if (!target) {
    const refreshed = await check();
    if (!refreshed) {
      throw new Error("No update available");
    }
    activeUpdate = refreshed;
    target = refreshed;
  }

  let totalBytes: number | null = null;
  let downloadedBytes = 0;

  await target.downloadAndInstall((event: DownloadEvent) => {
    if (event.event === "Started") {
      totalBytes =
        typeof event.data.contentLength === "number" && event.data.contentLength > 0
          ? event.data.contentLength
          : null;
      downloadedBytes = 0;
      onProgress({
        downloadedBytes,
        totalBytes,
        percentage: totalBytes ? 0 : null,
      });
    } else if (event.event === "Progress") {
      downloadedBytes += event.data.chunkLength;
      const percentage =
        totalBytes && totalBytes > 0
          ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
          : null;
      onProgress({ downloadedBytes, totalBytes, percentage });
    } else if (event.event === "Finished") {
      onProgress({
        downloadedBytes: totalBytes ?? downloadedBytes,
        totalBytes,
        percentage: 100,
      });
      onInstalling();
    }
  });

  await clearActiveUpdate();
}

export async function relaunchApplication(): Promise<void> {
  if (!isTauriEnvironment()) return;
  await relaunch();
}
