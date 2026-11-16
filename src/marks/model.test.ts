import { describe, expect, it } from "vitest";
import { type Mark, chooseVisible, countLine, markLabel, nudgeApart, recentReaders, returnCount, validateNewMark } from "./model.js";

const DEVICE = "3f2b6c1e-9a47-4d0b-8c55-1e2f3a4b5c6d";
const GOOD = { u: 0.25, v: 0.6, kind: 2, emblem: 11, colour: 5, device: DEVICE };

describe("validateNewMark", () => {
  it("accepts a well-formed mark", () => {
    expect(validateNewMark(GOOD)).toEqual({ ok: true, value: GOOD });
  });
  it.each([
    ["a body that is not an object", "nope", /object/],
    ["u outside 0 to 1", { ...GOOD, u: 1.01 }, /u/],
    ["v that is not a number", { ...GOOD, v: "0.5" }, /v/],
    ["a kind out of range", { ...GOOD, kind: 6 }, /kind/],
    ["a kind that is not a whole number", { ...GOOD, kind: 1.5 }, /kind/],
    ["an emblem out of range", { ...GOOD, emblem: 12 }, /emblem/],
    ["a colour out of range", { ...GOOD, colour: -1 }, /colour/],
    ["a device that is not a UUID", { ...GOOD, device: "me" }, /device/],
    ["a missing field", { u: 0.2, v: 0.2, kind: 1, emblem: 1, colour: 1 }, /device/],
    ["an unknown field", { ...GOOD, text: "hello" }, /text/],
    ["a number that is not finite", { ...GOOD, u: Number.NaN }, /u/],
  ])("rejects %s", (_name, body, pattern) => {
    const result = validateNewMark(body);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(pattern);
  });
});

const mark = (id: string, likes: number, minutesAgo: number): Mark => ({
  id, plate: "hess", u: 0.5, v: 0.5, kind: 0, emblem: 0, colour: 0, likes,
  createdAt: new Date(Date.UTC(2026, 10, 15, 12, 0) - minutesAgo * 60000).toISOString(),
});

describe("chooseVisible", () => {
  it("shows the reader's own marks first, then the most liked, then the newest", () => {
    const marks = [mark("old", 0, 90), mark("liked", 4, 60), mark("mine", 0, 80), mark("new", 0, 5), mark("liked-older", 4, 70)];
    expect(chooseVisible(marks, new Set(["mine"]), 40).map((m) => m.id)).toEqual(["mine", "liked", "liked-older", "new", "old"]);
  });
  it("stops at the limit, and never drops the reader's own to make room", () => {
    const crowd = Array.from({ length: 60 }, (_, i) => mark(`m${i}`, 60 - i, i));
    const shown = chooseVisible([...crowd, mark("mine", 0, 999)], new Set(["mine"]), 40);
    expect(shown.length).toBe(40);
    expect(shown[0].id).toBe("mine");
  });
  it("does not show the same mark twice when it arrives from two places", () => {
    expect(chooseVisible([mark("a", 0, 1), mark("a", 0, 1)], new Set(), 40).length).toBe(1);
  });
});

describe("returnCount", () => {
  it("is the marks that arrived since the last visit, without the reader's own", () => {
    expect(returnCount(7, 2)).toBe(5);
  });
  it("is never less than zero", () => {
    expect(returnCount(1, 3)).toBe(0);
  });
});

describe("nudgeApart", () => {
  it("leaves a mark alone when nothing is within two degrees", () => {
    expect(nudgeApart({ az: 10, el: 0 }, [{ az: 0, el: 0 }], 2)).toEqual({ az: 10, el: 0 });
  });
  it("moves a mark out to two degrees from one it would crowd", () => {
    const moved = nudgeApart({ az: 0.5, el: 0 }, [{ az: 0, el: 0 }], 2);
    expect(Math.hypot(moved.az, moved.el)).toBeCloseTo(2);
    expect(moved.az).toBeGreaterThan(0);
  });
  it("picks a direction when two marks land on exactly the same spot", () => {
    const moved = nudgeApart({ az: 3, el: 3 }, [{ az: 3, el: 3 }], 2);
    expect(Math.hypot(moved.az - 3, moved.el - 3)).toBeCloseTo(2);
  });
});

describe("nudgeApart in a crowd", () => {
  const apart = (a: { az: number; el: number }, b: { az: number; el: number }): number => Math.hypot(a.az - b.az, a.el - b.el);
  it("finds room when pushed from one neighbour into another", () => {
    const others = [{ az: 0, el: 0 }, { az: 2, el: 0 }];
    const placed = nudgeApart({ az: 1, el: 0.1 }, others, 2);
    for (const other of others) expect(apart(placed, other)).toBeGreaterThanOrEqual(2 - 1e-6);
    expect(apart(placed, { az: 1, el: 0.1 })).toBeLessThan(4);
  });
  it("finds room inside a ring of neighbours", () => {
    const others = [0, 60, 120, 180, 240, 300].map((deg) => ({ az: 10 + 2 * Math.cos((deg * Math.PI) / 180), el: 2 * Math.sin((deg * Math.PI) / 180) }));
    others.push({ az: 10, el: 0 });
    const placed = nudgeApart({ az: 10.2, el: 0.1 }, others, 2);
    for (const other of others) expect(apart(placed, other)).toBeGreaterThanOrEqual(2 - 1e-6);
  });
});

describe("countLine", () => {
  it("says so when nobody has marked the plate", () => {
    expect(countLine(0, 0)).toBe("No reader has marked the plate ahead yet");
  });
  it("counts one reader and many", () => {
    expect(countLine(1, 0)).toBe("1 reader left marks in the plate ahead");
    expect(countLine(12, 0)).toBe("12 readers left marks in the plate ahead");
  });
  it("adds what arrived since the last visit", () => {
    expect(countLine(12, 3)).toBe("12 readers \u00b7 3 new marks since your visit");
    expect(countLine(1, 1)).toBe("1 reader \u00b7 1 new mark since your visit");
  });
});

describe("recentReaders", () => {
  const mark = (id: string, emblem: number, colour: number, createdAt: string): Mark => ({
    id, plate: "hess", u: 0.5, v: 0.5, kind: 0, emblem, colour, createdAt, likes: 0,
  });
  const marks = [
    mark("a", 1, 1, "2026-11-01T10:00:00.000Z"),
    mark("b", 2, 2, "2026-11-03T10:00:00.000Z"),
    mark("c", 1, 1, "2026-11-04T10:00:00.000Z"),
    mark("mine", 9, 3, "2026-11-05T10:00:00.000Z"),
    mark("d", 4, 0, "2026-11-02T10:00:00.000Z"),
  ];
  it("lists other readers' bookplates, the latest first, each once", () => {
    expect(recentReaders(marks, new Set(["mine"]), 6)).toEqual([
      { emblem: 1, colour: 1 },
      { emblem: 2, colour: 2 },
      { emblem: 4, colour: 0 },
    ]);
  });
  it("stops at the limit", () => {
    expect(recentReaders(marks, new Set(["mine"]), 2)).toHaveLength(2);
  });
});

describe("markLabel", () => {
  it("names the kind of mark", () => {
    expect(markLabel(3, { own: false, likes: 0, likesOn: false })).toBe("Beautiful");
    expect(markLabel(4, { own: false, likes: 0, likesOn: false })).toBe("Terrible");
  });

  it("says when the mark is the reader's own, which is what the emblem beside it means", () => {
    expect(markLabel(3, { own: true, likes: 0, likesOn: false })).toBe("Beautiful · yours");
  });

  it("shows no count of likes while likes are off, whatever the mark carries", () => {
    expect(markLabel(0, { own: false, likes: 7, likesOn: false })).toBe("Look here");
    expect(markLabel(0, { own: true, likes: 7, likesOn: false })).toBe("Look here · yours");
  });

  it("shows the likes only when they are on and there are some", () => {
    expect(markLabel(0, { own: false, likes: 7, likesOn: true })).toBe("Look here · 7");
    expect(markLabel(0, { own: false, likes: 0, likesOn: true })).toBe("Look here");
  });

  it("gives an unknown kind no name instead of failing", () => {
    expect(markLabel(99, { own: false, likes: 0, likesOn: false })).toBe("");
  });
});
