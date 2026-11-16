import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { angleFromForward, directionOf, nearestWithin, placePanel, pointAt, spanAt } from "./placement.js";

const PANEL = { widthDeg: 22, heightDeg: 10 };
/** Half the hotspot's hit area: the panel must stay clear of this much around it. */
const HIT_RADIUS = 2;

const covers = (panel: { az: number; el: number }, spot: { az: number; el: number }): boolean =>
  Math.abs(spot.az - panel.az) < PANEL.widthDeg / 2 + HIT_RADIUS &&
  Math.abs(spot.el - panel.el) < PANEL.heightDeg / 2 + HIT_RADIUS;

describe("spanAt", () => {
  it("is the width that fills an angle at a distance", () => {
    expect(spanAt(2, 22)).toBeCloseTo(2 * 2 * Math.tan((11 * Math.PI) / 180));
    expect(spanAt(10, 1.5)).toBeCloseTo(0.2618, 3);
  });
});

describe("directionOf and pointAt", () => {
  it("call straight ahead zero, right positive and up positive", () => {
    expect(directionOf(new Vector3(0, 0, -3))).toEqual({ az: 0, el: 0 });
    expect(directionOf(new Vector3(1, 0, -1)).az).toBeCloseTo(45);
    expect(directionOf(new Vector3(0, 1, -1)).el).toBeCloseTo(45);
  });
  it("undo each other", () => {
    const d = directionOf(pointAt({ az: 17, el: -9 }, 2));
    expect(d.az).toBeCloseTo(17);
    expect(d.el).toBeCloseTo(-9);
    expect(pointAt({ az: 17, el: -9 }, 2).length()).toBeCloseTo(2);
  });
});

describe("placePanel", () => {
  it("never puts the panel's centre more than 20 degrees from straight ahead, wherever the hotspot is", () => {
    for (let az = -55; az <= 55; az += 5) {
      for (let el = -28; el <= 28; el += 4) {
        expect(angleFromForward(placePanel({ az, el }, PANEL))).toBeLessThanOrEqual(20.001);
      }
    }
  });

  it("never covers its hotspot", () => {
    for (let az = -55; az <= 55; az += 5) {
      for (let el = -28; el <= 28; el += 4) {
        expect(covers(placePanel({ az, el }, PANEL), { az, el })).toBe(false);
      }
    }
  });

  it("stays beside a hotspot that is near the middle of the view", () => {
    const spot = { az: 4, el: 3 };
    const panel = placePanel(spot, PANEL);
    expect(Math.hypot(panel.az - spot.az, panel.el - spot.el)).toBeLessThan(16);
  });

  it("comes as close as the 20 degree limit allows to a hotspot far out at the side", () => {
    const panel = placePanel({ az: 50, el: 5 }, PANEL);
    expect(panel.az).toBeGreaterThan(10);
    expect(angleFromForward(panel)).toBeGreaterThan(19);
  });
});

describe("nearestWithin", () => {
  const marks = [
    { az: 0, el: 0 },
    { az: 3, el: 0 },
    { az: 40, el: -5 },
  ];
  it("finds the closest direction inside the limit", () => {
    expect(nearestWithin({ az: 2.2, el: 0.3 }, marks, 2)).toBe(1);
    expect(nearestWithin({ az: 0.4, el: -0.2 }, marks, 2)).toBe(0);
  });
  it("finds nothing when all are farther than the limit", () => {
    expect(nearestWithin({ az: 20, el: 0 }, marks, 2)).toBe(-1);
    expect(nearestWithin({ az: 0, el: 0 }, [], 2)).toBe(-1);
  });
});
