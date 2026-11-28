import { describe, expect, it } from "vitest";
import type { Mark } from "./model.js";
import { LocalStore } from "./storage.js";

const mark = (id: string, plate: string): Mark => ({ id, plate, u: 0.5, v: 0.5, kind: 0, emblem: 1, colour: 1, createdAt: "2026-11-28T00:00:00.000Z", likes: 0 });

describe("LocalStore", () => {
  it("counts the reader's own marks in every plate, opened in this visit or not", () => {
    const store = new LocalStore(null);
    expect(store.ownCount).toBe(0);
    store.addOwn(mark("a", "hess"));
    store.addOwn(mark("b", "hess"));
    store.addOwn(mark("c", "lejeune"));
    // The same mark stored again is still one mark.
    store.addOwn(mark("c", "lejeune"));
    expect(store.ownCount).toBe(3);
    expect(store.ownMarks("hess")).toHaveLength(2);
  });
});
