import { describe, expect, it } from "vitest";
import { savedState } from "./progress.js";
import { type Progress, ProgressStore } from "./progress.js";

function fakeStorage(broken = false): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => { if (broken) throw new Error("denied"); return data.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (broken) throw new Error("full"); data.set(k, v); },
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    length: 0,
  };
}

const INSIDE: Progress = { state: "inside", book: "hess", plate: "lejeune", narration: 21.4, opened: ["hess", "lejeune"], savedAt: "2026-11-15T10:00:00.000Z" };

describe("ProgressStore", () => {
  it("has nothing to offer before anything is saved", () => {
    expect(new ProgressStore(fakeStorage()).load()).toBeNull();
  });

  it("gives back what was saved, in a later visit", () => {
    const storage = fakeStorage();
    new ProgressStore(storage).save(INSIDE);
    expect(new ProgressStore(storage).load()).toEqual(INSIDE);
  });

  it("forgets it when the reader starts again", () => {
    const storage = fakeStorage();
    const store = new ProgressStore(storage);
    store.save(INSIDE);
    store.clear();
    expect(new ProgressStore(storage).load()).toBeNull();
  });

  it("keeps the place where the earlier build's demo reads it, so a rollback picks up the same visit", () => {
    const storage = fakeStorage();
    storage.setItem("borodino-plate-progress", "real-reader");
    const store = new ProgressStore(storage);
    store.save(INSIDE);
    expect(JSON.parse(storage.getItem("borodino-social-demo-progress")!)).toEqual(INSIDE);
    // Start again: the earlier build must not offer the old place either.
    store.clear();
    expect(storage.getItem("borodino-social-demo-progress")).toBeNull();
    expect(new ProgressStore(storage).load()).toBeNull();
    // The earlier public reader's place is never written.
    expect(storage.getItem("borodino-plate-progress")).toBe("real-reader");
  });

  it.each(["borodino-plate-progress", "borodino-social-demo-progress"])("continues a reader from %s at the featured painting", key => {
    const storage = fakeStorage();
    storage.setItem(key, JSON.stringify(INSIDE));
    const store = new ProgressStore(storage);
    expect(store.load("hess")).toEqual({ ...INSIDE, plate: "hess", opened: ["hess"] });
    expect(storage.getItem(key)).toBe(JSON.stringify(INSIDE));
    store.clear();
    expect(new ProgressStore(storage).load("hess")).toBeNull();
  });

  it("adopts the newest valid bookmark for this book once across both former entries", () => {
    const storage = fakeStorage();
    const first = { ...INSIDE, state: "page", savedAt: "2026-11-14T10:00:00Z" };
    storage.setItem("borodino-social-demo-progress", JSON.stringify(first));
    storage.setItem("borodino-plate-progress", JSON.stringify(INSIDE));
    const store = new ProgressStore(storage);
    expect(store.load("other")).toBeNull();
    expect(store.load("hess")?.state).toBe("inside");
    storage.setItem("borodino-social-demo-progress", JSON.stringify({ ...first, savedAt: "2026-11-16T10:00:00Z" }));
    expect(new ProgressStore(storage).load("hess")?.state).toBe("inside");
    store.save({ ...INSIDE, state: "plate" });
    expect(store.load("hess")?.state).toBe("plate");
  });

  it("recovers an earlier reader bookmark even if the other bookmarks are unreadable", () => {
    const storage = fakeStorage();
    storage.setItem("better-books-reading-progress", "{");
    storage.setItem("borodino-social-demo-progress", "{");
    storage.setItem("borodino-plate-progress", JSON.stringify(INSIDE));
    expect(new ProgressStore(storage).load("hess")?.narration).toBe(INSIDE.narration);
  });

  it("never throws when storage is refused: the visit simply cannot be continued", () => {
    const store = new ProgressStore(fakeStorage(true));
    expect(() => store.save(INSIDE)).not.toThrow();
    expect(store.load()).toBeNull();
    expect(() => store.clear()).not.toThrow();
    expect(new ProgressStore(null).load()).toBeNull();
  });

  it.each([
    ["text that is not JSON", "{nope"],
    ["a state it does not know", JSON.stringify({ ...INSIDE, state: "between" })],
    ["the book's first state, which is no progress", JSON.stringify({ ...INSIDE, state: "book" })],
    ["a plate id that could be a path", JSON.stringify({ ...INSIDE, plate: "../etc" })],
    ["a narration time that is not a number", JSON.stringify({ ...INSIDE, narration: "soon" })],
    ["opened plates that are not a list of ids", JSON.stringify({ ...INSIDE, opened: "hess" })],
  ])("offers nothing for %s", (_name, raw) => {
    const storage = fakeStorage();
    storage.setItem("borodino-plate-progress", raw);
    expect(new ProgressStore(storage).load()).toBeNull();
  });
});

describe("savedState", () => {
  it("keeps the states a visit can be picked up in", () => {
    expect(savedState("page")).toBe("page");
    expect(savedState("plate")).toBe("plate");
    expect(savedState("inside")).toBe("inside");
  });

  it("picks a visit left during the walk-in up inside the plate, where the walk-in began", () => {
    expect(savedState("walkin")).toBe("inside");
  });

  it("keeps nothing on the opening spread or in the dark between plates", () => {
    expect(savedState("book")).toBeNull();
    expect(savedState("between")).toBeNull();
  });
});
