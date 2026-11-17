import { describe, expect, it } from "vitest";
import { WALKIN_GROW_LIMIT, canvasGrowth, clipEnded, frameAt, steppingBack, steppingIn } from "./motion.js";

describe("canvasGrowth", () => {
  it("leaves the canvas its own size as the clip begins, and has grown by the amount asked as it ends", () => {
    expect(canvasGrowth(0, 0.15)).toBe(1);
    expect(canvasGrowth(1, 0.15)).toBeCloseTo(1.15, 9);
  });

  it("grows steadily in between, slowest at the two ends", () => {
    const at = (p: number): number => canvasGrowth(p, 0.15);
    expect(at(0.5)).toBeCloseTo(1.075, 9);
    for (let p = 0.05; p <= 1; p += 0.05) expect(at(p)).toBeGreaterThan(at(p - 0.05));
    expect(at(0.1) - at(0)).toBeLessThan(at(0.55) - at(0.45));
    expect(at(1) - at(0.9)).toBeLessThan(at(0.55) - at(0.45));
  });

  it("never grows by more than three tenths, whatever is asked", () => {
    expect(WALKIN_GROW_LIMIT).toBe(0.3);
    expect(canvasGrowth(1, 0.3)).toBeCloseTo(1.3, 9);
    expect(canvasGrowth(1, 0.8)).toBeCloseTo(1.3, 9);
  });

  it("never shrinks: nothing or a slip in the number leaves the canvas as it is", () => {
    expect(canvasGrowth(1, 0)).toBe(1);
    expect(canvasGrowth(1, -0.2)).toBe(1);
    expect(canvasGrowth(1, Number.NaN)).toBe(1);
    expect(canvasGrowth(-1, 0.15)).toBe(1);
    expect(canvasGrowth(7, 0.15)).toBeCloseTo(1.15, 9);
  });
});

describe("frameAt", () => {
  it("counts the clip's frames, so the picture is sent to the screen once for each and no more", () => {
    expect(frameAt(0, 30)).toBe(0);
    expect(frameAt(0.02, 30)).toBe(0);
    expect(frameAt(0.034, 30)).toBe(1);
    expect(frameAt(9.99, 30)).toBe(299);
  });
});

describe("clipEnded", () => {
  const clip = { seconds: 10, fps: 30 };

  it("is over when the clip says so, or has reached its last frame", () => {
    expect(clipEnded({ ...clip, time: 4, ended: false, waited: 4 })).toBe(false);
    expect(clipEnded({ ...clip, time: 10, ended: true, waited: 10 })).toBe(true);
    expect(clipEnded({ ...clip, time: 9.98, ended: false, waited: 10 })).toBe(true);
  });

  it("is over, too, if the clip stalls: the reader is never left waiting on it", () => {
    expect(clipEnded({ ...clip, time: 3, ended: false, waited: 12.9 })).toBe(false);
    expect(clipEnded({ ...clip, time: 3, ended: false, waited: 13.1 })).toBe(true);
  });
});

describe("steppingIn", () => {
  it("starts from the open relief with no clip, and ends on the clip's first frame with the relief smoothed away", () => {
    expect(steppingIn(0)).toEqual({ smooth: 0, clip: 0 });
    expect(steppingIn(1)).toEqual({ smooth: 1, clip: 1 });
  });

  it("smooths the relief first: the clip does not come over it until it is nearly even", () => {
    expect(steppingIn(0.4).clip).toBe(0);
    expect(steppingIn(0.4).smooth).toBeGreaterThan(0.7);
    expect(steppingIn(0.6).smooth).toBe(1);
  });
});

describe("steppingBack", () => {
  it("starts on the clip, grown as it ended, and ends on the still relief at its own size", () => {
    expect(steppingBack(0, 1.15)).toEqual({ clip: 1, growth: 1.15, smooth: 1 });
    const end = steppingBack(1, 1.15);
    expect(end.clip).toBe(0);
    expect(end.growth).toBe(1);
    expect(end.smooth).toBe(0);
  });

  it("has the canvas back at its own size before the relief, and the ground with it, begin to return", () => {
    // The ground is placed for a canvas of its own size: under a grown one the painted foot no longer meets it.
    for (const progress of [0, 0.2, 0.4, 0.59]) expect(steppingBack(progress, 1.3).smooth).toBe(1);
    const turning = steppingBack(0.6, 1.3);
    expect(turning.growth).toBe(1);
    expect(turning.clip).toBe(0);
    expect(turning.smooth).toBe(1);
    expect(steppingBack(0.8, 1.3).growth).toBe(1);
    expect(steppingBack(0.8, 1.3).smooth).toBeLessThan(1);
  });

  it("lets the clip go before the relief comes back, so depth never shows under a moving picture", () => {
    expect(steppingBack(0.3, 1.15).smooth).toBe(1);
    expect(steppingBack(0.7, 1.15).clip).toBe(0);
    expect(steppingBack(0.7, 1.15).smooth).toBeGreaterThan(0);
  });
});
