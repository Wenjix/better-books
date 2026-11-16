import { describe, expect, it } from "vitest";
import { busGains, leavingSound, narrationFadeSeconds, nextGunDelay } from "./gains.js";

const GAINS = { narration: 1, ambient: 0.35, interface: 0.5 };

describe("busGains", () => {
  it("keeps the ambient bed silent while the plate is closed", () => {
    expect(busGains({ open: 0, narrating: false, gains: GAINS }).ambient).toBe(0);
  });
  it("opens the ambient bed with the plate", () => {
    expect(busGains({ open: 0.5, narrating: false, gains: GAINS }).ambient).toBeCloseTo(0.175);
    expect(busGains({ open: 1, narrating: false, gains: GAINS }).ambient).toBeCloseTo(0.35);
  });
  it("ducks the ambient bed by half under narration", () => {
    expect(busGains({ open: 1, narrating: true, gains: GAINS }).ambient).toBeCloseTo(0.175);
  });
  it("passes the narration and interface gains straight through", () => {
    const g = busGains({ open: 0.2, narrating: true, gains: GAINS });
    expect([g.narration, g.interface]).toEqual([1, 0.5]);
  });
  it("does not let an open amount outside 0..1 push the bed past its gain", () => {
    expect(busGains({ open: 3, narrating: false, gains: GAINS }).ambient).toBeCloseTo(0.35);
    expect(busGains({ open: -1, narrating: false, gains: GAINS }).ambient).toBe(0);
  });
});

describe("nextGunDelay", () => {
  it("waits between the shortest and longest gap", () => {
    expect(nextGunDelay(() => 0, 5, 14)).toBe(5);
    expect(nextGunDelay(() => 0.5, 5, 14)).toBe(9.5);
    expect(nextGunDelay(() => 0.999, 5, 14)).toBeLessThan(14);
  });
});

describe("narrationFadeSeconds", () => {
  it("brings the voice back gently after a note", () => {
    expect(narrationFadeSeconds("note")).toBe(0.5);
  });
  it("picks the voice up at once after the first page: long enough not to click, too short to swallow a word", () => {
    expect(narrationFadeSeconds("landing")).toBeGreaterThan(0.01);
    expect(narrationFadeSeconds("landing")).toBeLessThanOrEqual(0.1);
  });
});

describe("leavingSound", () => {
  it("plays the settling swell when the plate is closed back to the book", () => {
    expect(leavingSound("page")).toBe("close");
    expect(leavingSound("bare")).toBe("close");
  });

  it("plays nothing when the ribbon leads on to another painting", () => {
    // That swell lasts as long as a close and settles into a room. The fold before a link is
    // shorter, and what follows is another open field: the swell would run on over its arrival.
    expect(leavingSound("plate")).toBeNull();
  });
});
