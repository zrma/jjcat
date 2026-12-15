import { describe, expect, it } from "vitest";
import { failureBackoffMs, nextRefreshDelayMs, planRepositoryRefreshes } from "./refreshScheduler";

describe("background refresh scheduling", () => {
  it("uses shorter active intervals and immediately schedules missing or stale caches", () => {
    const now = Date.parse("2026-01-02T03:04:05Z");
    expect(
      nextRefreshDelayMs({
        active: true,
        cachedAt: "2026-01-02T03:03:55Z",
        now,
      }),
    ).toBe(20_000);
    expect(
      nextRefreshDelayMs({
        active: false,
        cachedAt: "2026-01-02T03:00:00Z",
        now,
      }),
    ).toBe(1_000);
    expect(nextRefreshDelayMs({ active: false, now })).toBe(1_000);
  });

  it("backs off failures with a bounded exponential delay", () => {
    expect([1, 2, 3, 8].map(failureBackoffMs)).toEqual([15_000, 30_000, 60_000, 300_000]);
  });

  it("plans exactly one timer per open repository", () => {
    const plan = planRepositoryRefreshes(["one", "one", "two"], "one", {}, { two: 30_000 }, 0);
    expect(plan).toEqual([
      { repositoryId: "one", delayMs: 1_000 },
      { repositoryId: "two", delayMs: 30_000 },
    ]);
  });
});

it("keeps the retry deadline when another tab refreshes", () => {
  const retryAt = { offline: 60_000 };
  const delay = (now: number) =>
    planRepositoryRefreshes(["offline"], null, {}, retryAt, now)[0].delayMs;
  expect(delay(30_000)).toBe(30_000);
  expect(delay(59_900)).toBe(100);
  expect(delay(61_000)).toBe(0);
});
