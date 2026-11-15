import { describe, expect, it } from "vitest";
import { linkProblems, plateShape, shapeProblems } from "./rules.js";

const DEFAULTS = { D0: 3, near: 2.4, far: 15, coverageDeg: 110 };

describe("plateShape", () => {
  it("uses the shared numbers for a plate that sets none of its own", () => {
    expect(plateShape({}, DEFAULTS)).toEqual(DEFAULTS);
  });
  it("takes a plate's own coverage, distances and canvas distance", () => {
    expect(plateShape({ coverageDeg: 78, near: 2, far: 9, d0: 3.4 }, DEFAULTS)).toEqual({ D0: 3.4, near: 2, far: 9, coverageDeg: 78 });
  });
  it("follows the shared numbers as they are tuned, where the plate has none of its own", () => {
    expect(plateShape({ coverageDeg: 78 }, { ...DEFAULTS, near: 3, coverageDeg: 90 })).toEqual({ D0: 3, near: 3, far: 15, coverageDeg: 78 });
  });
  it("ignores a value that makes no sense, rather than draw a broken plate", () => {
    expect(plateShape({ coverageDeg: 400, d0: -1, near: "2" }, DEFAULTS)).toEqual(DEFAULTS);
    // near must stay nearer than far, whichever of the two the plate set.
    expect(plateShape({ near: 20 }, DEFAULTS)).toEqual(DEFAULTS);
    expect(plateShape({ far: 2 }, DEFAULTS)).toEqual(DEFAULTS);
  });
});

describe("shapeProblems", () => {
  it("passes a plate with no overrides, and one with sensible ones", () => {
    expect(shapeProblems({})).toEqual([]);
    expect(shapeProblems({ coverageDeg: 78, near: 2, far: 9, d0: 3.4 })).toEqual([]);
  });
  it("names each override that is out of range", () => {
    expect(shapeProblems({ coverageDeg: 400 }).join()).toMatch(/coverageDeg/);
    expect(shapeProblems({ d0: 0 }).join()).toMatch(/d0/);
    expect(shapeProblems({ near: "2" }).join()).toMatch(/near/);
    expect(shapeProblems({ near: 9, far: 4 }).join()).toMatch(/near.*far|far.*near/);
  });
});

describe("shapeProblems against the shared numbers", () => {
  it("fails a lone near or far that the other, shared, distance makes impossible", () => {
    expect(shapeProblems({ near: 20 }, DEFAULTS).join()).toMatch(/near.*20.*far.*15/);
    expect(shapeProblems({ far: 2 }, DEFAULTS).join()).toMatch(/near.*2\.4.*far.*2/);
  });
  it("passes a lone near or far that fits", () => {
    expect(shapeProblems({ near: 3 }, DEFAULTS)).toEqual([]);
    expect(shapeProblems({ far: 9 }, DEFAULTS)).toEqual([]);
  });
  it("agrees with plateShape: whatever it passes, the plate really uses", () => {
    for (const meta of [{ near: 20 }, { far: 2 }, { near: 3 }, { far: 9 }, { near: 4, far: 6 }, { coverageDeg: 78 }]) {
      const used = plateShape(meta, DEFAULTS);
      const kept = Object.entries(meta).every(([key, value]) => used[key === "d0" ? "D0" : (key as "near" | "far" | "coverageDeg")] === value);
      expect(shapeProblems(meta, DEFAULTS).length === 0).toBe(kept);
    }
  });
});

describe("linkProblems", () => {
  const plates = ["hess", "lejeune"];
  it("passes a link to another plate with a short label", () => {
    expect(linkProblems({ to: "lejeune", label: "The same day, by a French officer who was there." }, "hess", plates)).toEqual([]);
  });
  it("fails a link to a plate that is not there, or to itself", () => {
    expect(linkProblems({ to: "nowhere", label: "Onward." }, "hess", plates).join()).toMatch(/nowhere/);
    expect(linkProblems({ to: "hess", label: "Onward." }, "hess", plates).join()).toMatch(/itself/);
  });
  it("fails a link with no label, or one too long to read on a ribbon", () => {
    expect(linkProblems({ to: "lejeune" }, "hess", plates).join()).toMatch(/label/);
    expect(linkProblems({ to: "lejeune", label: "one two three four five six seven eight nine ten eleven twelve thirteen" }, "hess", plates).join()).toMatch(/13 words/);
  });
});

describe("plateShape with numbers set from the URL", () => {
  it("lets a number set from the URL win over the plate's own, so a plate can be tuned on the spot", () => {
    const meta = { coverageDeg: 78, near: 2, far: 9, d0: 3.4 };
    const fromUrl = { ...DEFAULTS, coverageDeg: 90, far: 11 };
    expect(plateShape(meta, fromUrl, new Set(["coverageDeg", "far"]))).toEqual({ D0: 3.4, near: 2, far: 11, coverageDeg: 90 });
  });
  it("still keeps near nearer than far", () => {
    expect(plateShape({ near: 4 }, { ...DEFAULTS, far: 3 }, new Set(["far"]))).toEqual({ ...DEFAULTS, far: 3 });
  });
});
