import { describe, expect, it } from "vitest";
import { PlateCache } from "./plateCache.js";

function loader() {
  const calls: string[] = [];
  const failing = new Set<string>();
  const load = async (id: string): Promise<{ id: string }> => {
    calls.push(id);
    if (failing.has(id)) throw new Error(`no ${id}`);
    return { id };
  };
  return { calls, failing, load };
}

describe("PlateCache", () => {
  it("fetches a plate once, however often it is asked for", async () => {
    const { calls, load } = loader();
    const cache = new PlateCache(load);
    const [a, b] = await Promise.all([cache.prepare("hess"), cache.prepare("hess")]);
    expect(a).toBe(b);
    expect(await cache.prepare("hess")).toBe(a);
    expect(calls).toEqual(["hess"]);
  });

  it("says whether a plate is ready without waiting", async () => {
    const { load } = loader();
    const cache = new PlateCache(load);
    expect(cache.ready("hess")).toBeNull();
    const pending = cache.prepare("hess");
    expect(cache.ready("hess")).toBeNull();
    await pending;
    expect(cache.ready("hess")).toEqual({ id: "hess" });
  });

  it("forgets a plate that failed, so it can be tried again", async () => {
    const { calls, failing, load } = loader();
    const cache = new PlateCache(load);
    failing.add("lejeune");
    await expect(cache.prepare("lejeune")).rejects.toThrow(/no lejeune/);
    expect(cache.ready("lejeune")).toBeNull();
    failing.clear();
    expect(await cache.prepare("lejeune")).toEqual({ id: "lejeune" });
    expect(calls).toEqual(["lejeune", "lejeune"]);
  });

  it("keeps only the plates it is told to, and lets the rest go", async () => {
    const { calls, load } = loader();
    const released: string[] = [];
    const cache = new PlateCache(load, (plate) => released.push(plate.id));
    await Promise.all([cache.prepare("a"), cache.prepare("b"), cache.prepare("c")]);
    cache.keep(["a", "c"]);
    expect(released).toEqual(["b"]);
    expect(cache.ready("b")).toBeNull();
    expect(cache.ready("a")).not.toBeNull();
    await cache.prepare("b");
    expect(calls).toEqual(["a", "b", "c", "b"]);
  });
});
