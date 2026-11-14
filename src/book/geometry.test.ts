import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { BOOK, PAGE, SEAT } from "../config.js";
import { leafProfile, pageMetrics, pagePoint, toWorld } from "./geometry.js";

const eye = new Vector3(0, SEAT.eyeHeight, 0);
const m = pageMetrics();

/** Distance from the seated eye to a point on a page, in metres. */
function distance(side: "left" | "right", u: number, y: number): number {
  return toWorld(pagePoint(side, u, y)).distanceTo(eye);
}

describe("the book's place in front of the seat", () => {
  it("is 45 to 60 cm away and below the eye line", () => {
    const spine = toWorld(pagePoint("left", 0, 0));
    expect(spine.distanceTo(eye)).toBeGreaterThanOrEqual(0.45);
    expect(spine.distanceTo(eye)).toBeLessThanOrEqual(0.6);
    expect(spine.y).toBeLessThan(SEAT.eyeHeight);
    expect(toWorld(pagePoint("left", m.width, m.height / 2)).y).toBeLessThan(SEAT.eyeHeight);
  });

  it("is centred on the forward axis", () => {
    expect(toWorld(pagePoint("left", 0, 0)).x).toBeCloseTo(0);
    expect(toWorld(pagePoint("left", 0.1, 0)).x).toBeCloseTo(-toWorld(pagePoint("right", 0.1, 0)).x);
  });
});

describe("type size", () => {
  it("is at least 24 mm of em per metre of distance at every corner of both pages", () => {
    const farthest = m.em / PAGE.minEmPerMetre;
    for (const side of ["left", "right"] as const) {
      for (const u of [0, m.width]) {
        for (const y of [-m.height / 2, m.height / 2]) {
          expect(distance(side, u, y)).toBeLessThanOrEqual(farthest);
        }
      }
    }
  });

  it("gives the page enough height for its heading, text lines and foot line", () => {
    const lines = 1 + PAGE.textLines + 1;
    expect(m.height).toBeGreaterThan(m.marginTop + m.marginBottom + lines * m.leading);
  });
});

describe("the turning leaf", () => {
  const sample = (progress: number) =>
    Array.from({ length: 9 }, (_, i) => leafProfile(progress, (i / 8) * m.width));

  it("starts lying on the right-hand page", () => {
    for (const [i, p] of sample(0).entries()) {
      const rest = pagePoint("right", (i / 8) * m.width, 0);
      expect(p.x).toBeCloseTo(rest.x, 6);
      expect(p.z).toBeCloseTo(rest.z, 6);
    }
  });

  it("ends lying on the left-hand page", () => {
    for (const [i, p] of sample(1).entries()) {
      const rest = pagePoint("left", (i / 8) * m.width, 0);
      expect(p.x).toBeCloseTo(rest.x, 6);
      expect(p.z).toBeCloseTo(rest.z, 6);
    }
  });

  it("stays hinged at the spine and never stretches", () => {
    for (const progress of [0.2, 0.5, 0.8]) {
      const points = sample(progress);
      expect(points[0].x).toBeCloseTo(0);
      expect(points[0].z).toBeCloseTo(0);
      for (let i = 1; i < points.length; i++) {
        const step = Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
        expect(step).toBeLessThanOrEqual(m.width / 8 + 1e-9);
        expect(step).toBeGreaterThan((m.width / 8) * 0.97);
      }
    }
  });

  it("rises towards the reader in the middle of the turn", () => {
    const edge = leafProfile(0.5, m.width);
    expect(edge.z).toBeGreaterThan(pagePoint("right", m.width, 0).z + 0.1);
  });
});

describe("config sanity", () => {
  it("opens the book by a small angle on each side", () => {
    expect(BOOK.openingDeg).toBeGreaterThan(0);
    expect(BOOK.openingDeg).toBeLessThan(45);
  });
});
