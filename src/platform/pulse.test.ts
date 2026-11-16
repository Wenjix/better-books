import { describe, expect, it } from "vitest";
import { ping, slowPulse } from "./pulse.js";

describe("slowPulse", () => {
  it("swells from 0 to 1 and back once a period", () => {
    expect(slowPulse(0, 3)).toBeCloseTo(0, 6);
    expect(slowPulse(1.5, 3)).toBeCloseTo(1, 6);
    expect(slowPulse(3, 3)).toBeCloseTo(0, 6);
    expect(slowPulse(0.75, 3)).toBeCloseTo(0.5, 6);
  });

  it("stays between 0 and 1", () => {
    for (let t = 0; t < 10; t += 0.07) {
      expect(slowPulse(t)).toBeGreaterThanOrEqual(0);
      expect(slowPulse(t)).toBeLessThanOrEqual(1);
    }
  });

  it("is slow: one swell takes at least two seconds", () => {
    // From rest to full and back to rest, with the period left at its default.
    let back = 0;
    for (let t = 0.05; t < 10; t += 0.05) {
      if (slowPulse(t) < 0.001) {
        back = t;
        break;
      }
    }
    expect(back).toBeGreaterThanOrEqual(2);
  });
});

describe("ping", () => {
  it("starts at the ring's own size, fully there", () => {
    expect(ping(0, 2)).toEqual({ scale: 1, opacity: 1 });
  });

  it("spreads and fades to nothing by the end of the period", () => {
    const late = ping(1.99, 2);
    expect(late.scale).toBeGreaterThan(1.8);
    expect(late.opacity).toBeLessThan(0.01);
  });

  it("only ever grows and fades within a period, then starts again", () => {
    let last = ping(0, 2);
    for (let t = 0.1; t < 2; t += 0.1) {
      const now = ping(t, 2);
      expect(now.scale).toBeGreaterThan(last.scale);
      expect(now.opacity).toBeLessThan(last.opacity);
      last = now;
    }
    expect(ping(2, 2).scale).toBeCloseTo(1, 6);
  });
});
