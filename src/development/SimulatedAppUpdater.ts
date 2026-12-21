import type { AppUpdater } from "../appUpdater";
import type { AppUpdateInfo } from "../lib/appUpdate";

export class SimulatedAppUpdater implements AppUpdater {
  private readonly scenario = new URLSearchParams(window.location.search).get("appUpdate");
  private update: AppUpdateInfo | null = null;

  async check() {
    if (this.scenario === "check-error") {
      throw new Error("Synthetic update check failure.");
    }
    this.update =
      this.scenario === "available" || this.scenario === "download-error"
        ? {
            currentVersion: "0.9.1",
            version: "0.9.2",
            date: "2026-07-30T00:00:00Z",
            notes: "Synthetic updater state for rendered verification.",
          }
        : null;
    return this.update;
  }

  async downloadAndInstall(
    onProgress: (chunkLength: number, contentLength?: number) => void,
  ) {
    if (!this.update) throw new Error("No synthetic update is pending.");
    for (const chunk of [18, 24, 28, 30]) {
      await delay(600);
      onProgress(chunk, 100);
      if (this.scenario === "download-error" && chunk === 24) {
        throw new Error("Synthetic updater download failure.");
      }
    }
  }

  async restart() {
    document.body.dataset.updateRestartRequested = "true";
  }

  async onManualCheck() {
    return () => undefined;
  }
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}
