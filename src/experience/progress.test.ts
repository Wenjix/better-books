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
