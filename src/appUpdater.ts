import { isTauriRuntime } from "./bridge";
import { SimulatedAppUpdater } from "./development/SimulatedAppUpdater";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { relaunch } from "@tauri-apps/plugin-process";
import {
  check,
  type DownloadEvent,
  type Update,
} from "@tauri-apps/plugin-updater";
import type { AppUpdateInfo } from "./lib/appUpdate";

const CHECK_TIMEOUT_MS = 10_000;
const DOWNLOAD_TIMEOUT_MS = 120_000;
const MENU_CHECK_EVENT = "jjcat://check-for-updates";

export interface AppUpdater {
  check(): Promise<AppUpdateInfo | null>;
  downloadAndInstall(
    onProgress: (chunkLength: number, contentLength?: number) => void,
  ): Promise<void>;
  restart(): Promise<void>;
  onManualCheck(handler: () => void): Promise<UnlistenFn>;
}

class TauriAppUpdater implements AppUpdater {
  private pending: Update | null = null;

  async check() {
    if (this.pending) return updateInfo(this.pending);
    this.pending = await check({ timeout: CHECK_TIMEOUT_MS });
    return this.pending ? updateInfo(this.pending) : null;
  }

  async downloadAndInstall(
    onProgress: (chunkLength: number, contentLength?: number) => void,
  ) {
    if (!this.pending) throw new Error("No app update is pending.");
    let contentLength: number | undefined;
    await this.pending.downloadAndInstall(
      (event: DownloadEvent) => {
        if (event.event === "Started") {
          contentLength = event.data.contentLength;
          return;
        }
        if (event.event === "Progress") {
          onProgress(event.data.chunkLength, contentLength);
        }
      },
      { timeout: DOWNLOAD_TIMEOUT_MS },
    );
  }

  restart() {
    return relaunch();
  }

  onManualCheck(handler: () => void) {
    return listen(MENU_CHECK_EVENT, handler);
  }
}

function updateInfo(update: Update): AppUpdateInfo {
  return {
    currentVersion: update.currentVersion,
    version: update.version,
    date: update.date ?? null,
    notes: update.body ?? null,
  };
}

export const appUpdater: AppUpdater =
  import.meta.env.DEV && !isTauriRuntime ? new SimulatedAppUpdater() : new TauriAppUpdater();
