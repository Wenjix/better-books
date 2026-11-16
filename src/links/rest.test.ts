import { describe, expect, it } from "vitest";
import { ribbonRest } from "./rest.js";

const RAD = Math.PI / 180;

// The book as it waits while a plate is open, with the numbers as they ship:
// the top of its stand is about 32 degrees below straight ahead, 0.64 m from the eye.
const BOOK = { bookTopDeg: 32.4, bookDistanceM: 0.64 };
const RIBBON = { halfHeightDeg: 2.1, gapDeg: 2, farDistanceM: 2 };

/** A point `distance` from the eye and `dropDeg` below straight ahead: [height, depth], the eye at the origin. */
const below = (dropDeg: number, distance: number): [number, number] => [-distance * Math.sin(dropDeg * RAD), -distance * Math.cos(dropDeg * RAD)];

describe("ribbonRest", () => {
  it("rests the ribbon just above the book: its lower edge a gap above the top of the stand", () => {
    const rest = ribbonRest({ lowestDeg: 40, ...BOOK, ...RIBBON });
    expect(rest.atBook).toBe(true);
    expect(rest.dropDeg).toBeCloseTo(32.4 - 2 - 2.1, 6);
  });

  it("hangs it at the book's own distance, not out by the painting", () => {
    expect(ribbonRest({ lowestDeg: 40, ...BOOK, ...RIBBON }).distanceM).toBe(0.64);
  });

  // A hand is lower than the eye. Seen from a hand, a ribbon two metres off that
  // looks "just above the book" from the eye is behind the book: the ray to it
  // passes through the book, and the pinch closes the plate instead of following
  // the ribbon. At the book's own distance the ribbon really is above the stand.
  const [standY, standZ] = below(BOOK.bookTopDeg, BOOK.bookDistanceM);
  /** Height of a hand's ray, on its way to a point, as it passes over the top of the stand. */
  const heightOverStand = (handY: number, handZ: number, toY: number, toZ: number): number =>
    handY + ((standZ - handZ) / (toZ - handZ)) * (toY - handY);

  it.each([
    ["a hand resting low to the right", -0.25, -0.1],
    ["a hand in the lap", -0.4, -0.2],
    ["a hand held out", -0.15, -0.3],
  ])("can be reached from %s without the ray passing through the top of the stand", (_name, handY, handZ) => {
    const rest = ribbonRest({ lowestDeg: 40, ...BOOK, ...RIBBON });
    const [ribbonY, ribbonZ] = below(rest.dropDeg, rest.distanceM);
    expect(heightOverStand(handY, handZ, ribbonY, ribbonZ)).toBeGreaterThan(standY + 0.02);
  });

  it("would not be reached from a low hand if it hung two metres off at the same height in the view", () => {
    // What the simulated hands found: the pinch closed the plate instead of following the ribbon.
    const rest = ribbonRest({ lowestDeg: 40, ...BOOK, ...RIBBON });
    const [farY, farZ] = below(rest.dropDeg, RIBBON.farDistanceM);
    expect(heightOverStand(-0.25, -0.1, farY, farZ)).toBeLessThan(standY);
    expect(heightOverStand(-0.4, -0.2, farY, farZ)).toBeLessThan(standY);
  });

  it("follows the book when it is tuned higher, lower, nearer or farther", () => {
    const high = ribbonRest({ lowestDeg: 40, bookTopDeg: 25, bookDistanceM: 0.5, ...RIBBON });
    const low = ribbonRest({ lowestDeg: 40, bookTopDeg: 38, bookDistanceM: 0.8, ...RIBBON });
    expect(high.dropDeg).toBeCloseTo(20.9, 6);
    expect(high.distanceM).toBe(0.5);
    expect(low.dropDeg).toBeCloseTo(33.9, 6);
    expect(low.distanceM).toBe(0.8);
  });

  it("can be lifted up the view from the address; it then hangs out by the painting, as a note does", () => {
    const rest = ribbonRest({ lowestDeg: 14, ...BOOK, ...RIBBON });
    expect(rest).toEqual({ dropDeg: 14, distanceM: 2, atBook: false });
  });

  it("never rises above straight ahead", () => {
    expect(ribbonRest({ lowestDeg: 40, bookTopDeg: 1, bookDistanceM: 0.6, ...RIBBON }).dropDeg).toBe(0);
    expect(ribbonRest({ lowestDeg: -5, ...BOOK, ...RIBBON }).dropDeg).toBe(0);
  });
});
