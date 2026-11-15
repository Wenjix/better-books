import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withTimeout } from "./timeout.js";

describe("withTimeout", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("passes through a load that finishes in time", async () => {
    const load = withTimeout(new Promise<string>((resolve) => setTimeout(() => resolve("picture"), 500)), 2000, "the picture");
    await vi.advanceTimersByTimeAsync(500);
    await expect(load).resolves.toBe("picture");
  });

  it("gives up on a load that takes too long, and says what it was", async () => {
    const load = withTimeout(new Promise<string>(() => {}), 2000, "the picture for plate hess");
    const settled = expect(load).rejects.toThrow("the picture for plate hess took longer than 2 s");
    await vi.advanceTimersByTimeAsync(2000);
    await settled;
  });

  it("passes on a load's own failure", async () => {
    await expect(withTimeout(Promise.reject(new Error("404")), 2000, "the picture")).rejects.toThrow("404");
  });

  it("leaves no timer behind once the load has settled", async () => {
    await withTimeout(Promise.resolve(1), 2000, "x");
    expect(vi.getTimerCount()).toBe(0);
  });
});
