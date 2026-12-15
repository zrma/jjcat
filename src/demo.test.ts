import { expect, it, vi } from "vitest";
import { DemoBridge } from "./demo";

it("releases cancelled demo refreshes", async () => {
  vi.stubGlobal("window", globalThis);
  try {
    const bridge = new DemoBridge();
    const result = bridge.refreshRepository("repo", "request");
    expect(await bridge.cancelRefresh("request")).toBe(true);
    await expect(result).rejects.toMatchObject({ kind: "cancelled" });
    expect(await bridge.cancelRefresh("request")).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});
