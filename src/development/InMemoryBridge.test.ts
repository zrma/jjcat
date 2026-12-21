import { expect, it, vi } from "vitest";
import { InMemoryBridge } from "./InMemoryBridge";

it("releases cancelled in-memory refreshes", async () => {
  vi.stubGlobal("window", globalThis);
  try {
    const bridge = new InMemoryBridge();
    const result = bridge.refreshRepository("repo", "request");
    expect(await bridge.cancelRefresh("request")).toBe(true);
    await expect(result).rejects.toMatchObject({ kind: "cancelled" });
    expect(await bridge.cancelRefresh("request")).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("isolates repository changes between browser sessions and returned snapshots", async () => {
  const bridge = new InMemoryBridge();
  const { registry } = await bridge.loadRegistry();
  const repository = registry.repositories[0];
  const pinned = repository.pinned;
  repository.pinned = !pinned;
  expect((await bridge.loadRegistry()).registry.repositories[0].pinned).toBe(pinned);
  await bridge.setRepositoryPinned(repository.id, !pinned);
  expect((await bridge.loadRegistry()).registry.repositories[0].pinned).toBe(!pinned);
  expect((await new InMemoryBridge().loadRegistry()).registry.repositories[0].pinned).toBe(pinned);
});
