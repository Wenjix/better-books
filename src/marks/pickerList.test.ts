import { describe, expect, it } from "vitest";
import { angleFromForward } from "../notes/placement.js";
import { farthestCorner, placeList, rowOffsets } from "./pickerList.js";

// About what six rows of glyph and label come to at the legibility floor.
const SIZE = { widthDeg: 17.6, heightDeg: 18.4 };

const covers = (centre: { az: number; el: number }, spot: { az: number; el: number }, size = SIZE): boolean =>
  Math.abs(spot.az - centre.az) < size.widthDeg / 2 && Math.abs(spot.el - centre.el) < size.heightDeg / 2;

describe("placeList", () => {
  const spots = [
    { az: 0, el: 0 },
    { az: 14, el: -6 },
    { az: -30, el: 4 },
    { az: 45, el: -20 },
    { az: -8, el: -22 },
    { az: 3, el: 18 },
    { az: -52, el: 25 },
    { az: 20, el: 0 },
  ];

  it.each(spots)("keeps every corner of the list within 20 degrees of straight ahead for a spot at $az, $el", (spot) => {
    const centre = placeList(spot, SIZE);
    expect(farthestCorner(centre, SIZE)).toBeLessThanOrEqual(20);
  });

  it.each(spots.filter((spot) => angleFromForward(spot) > 12))("does not cover a spot that is off to one side, at $az, $el", (spot) => {
    expect(covers(placeList(spot, SIZE), spot)).toBe(false);
  });

  it("does not cover a spot straight ahead either, though there is little room", () => {
    const spot = { az: 0, el: 0 };
    expect(covers(placeList(spot, SIZE), spot)).toBe(false);
  });

  it("opens level with a spot on the figures, not stacked above it where a desktop window would cut it off", () => {
    const spot = { az: 0, el: -7.4 };
    const centre = placeList(spot, SIZE);
    expect(Math.abs(centre.az)).toBeGreaterThanOrEqual(SIZE.widthDeg / 2);
    // The inside view on a desktop looks 18 degrees down and shows up to 12 degrees above straight ahead.
    expect(centre.el + SIZE.heightDeg / 2).toBeLessThanOrEqual(12);
  });

  it("stands off the spot by as much as it is asked to, where there is room", () => {
    const spot = { az: 0, el: -7.4 };
    const centre = placeList(spot, SIZE, { keepDeg: 1.4 });
    const clearBy = Math.max(Math.abs(spot.az - centre.az) - SIZE.widthDeg / 2, Math.abs(spot.el - centre.el) - SIZE.heightDeg / 2);
    expect(clearBy).toBeGreaterThanOrEqual(1.4);
    expect(farthestCorner(centre, SIZE)).toBeLessThanOrEqual(20);
  });

  it("opens beside the spot, not across the view from it", () => {
    const right = placeList({ az: 16, el: 0 }, SIZE);
    const left = placeList({ az: -16, el: 0 }, SIZE);
    expect(right.az).toBeGreaterThan(0);
    expect(left.az).toBeLessThan(0);
  });

  it("stays put for a small list that already fits beside its spot", () => {
    const small = { widthDeg: 6, heightDeg: 4 };
    const centre = placeList({ az: 2, el: 1 }, small, { clearDeg: 2 });
    expect(farthestCorner(centre, small)).toBeLessThanOrEqual(20);
    expect(covers(centre, { az: 2, el: 1 }, small)).toBe(false);
    expect(Math.hypot(centre.az - 2, centre.el - 1)).toBeLessThan(8);
  });

  it("centres a list too large for the limit, as the best that can be done", () => {
    const huge = { widthDeg: 36, heightDeg: 30 };
    const centre = placeList({ az: 10, el: 5 }, huge);
    expect(Math.abs(centre.az)).toBeLessThan(0.01);
    expect(Math.abs(centre.el)).toBeLessThan(0.01);
  });
});

describe("farthestCorner", () => {
  it("is the angle to the corner farthest from straight ahead", () => {
    expect(farthestCorner({ az: 0, el: 0 }, { widthDeg: 20, heightDeg: 0 })).toBeCloseTo(10, 6);
    expect(farthestCorner({ az: 5, el: 0 }, { widthDeg: 20, heightDeg: 0 })).toBeCloseTo(15, 6);
    expect(farthestCorner({ az: -5, el: -3 }, { widthDeg: 10, heightDeg: 6 })).toBeCloseTo(angleFromForward({ az: 10, el: 6 }), 6);
  });
});

describe("rowOffsets", () => {
  it("stacks the rows from the top down, centred on the middle of the list", () => {
    expect(rowOffsets(6, 3)).toEqual([7.5, 4.5, 1.5, -1.5, -4.5, -7.5]);
    expect(rowOffsets(1, 3)).toEqual([0]);
  });
});
