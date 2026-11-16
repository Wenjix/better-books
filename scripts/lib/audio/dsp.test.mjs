import { describe, expect, it } from "vitest";
import { applyGain, crossfadeLoop, fade, fitLength, gainFor, trimLeadingSilence } from "./dsp.mjs";

const RATE = 22050;
const tone = (seconds, hz = 441, level = 0.5) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => level * Math.sin((2 * Math.PI * hz * i) / RATE));
const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe("trimLeadingSilence", () => {
  it("takes away the silence before the sound, keeping a few milliseconds of run-in", () => {
    const sound = tone(0.5);
    const padded = new Float32Array(Math.round(0.3 * RATE) + sound.length);
    padded.set(sound, Math.round(0.3 * RATE));
    const trimmed = trimLeadingSilence(padded, RATE);
    expect(trimmed.length).toBeLessThan(sound.length + 0.01 * RATE);
    expect(trimmed.length).toBeGreaterThanOrEqual(sound.length);
  });

  it("leaves a clip that starts at once as it is, and never returns nothing", () => {
    expect(trimLeadingSilence(tone(0.2), RATE)).toHaveLength(Math.round(0.2 * RATE));
    expect(trimLeadingSilence(new Float32Array(1000), RATE).length).toBeGreaterThan(0);
  });
});

describe("fade", () => {
  it("starts and ends at nothing, so a clip cannot click, and leaves the middle alone", () => {
    const faded = fade(tone(1, 441, 0.5), RATE, 0.01, 0.1);
    expect(Math.abs(faded[0])).toBe(0);
    expect(Math.abs(faded[faded.length - 1])).toBeLessThan(1e-3);
    expect(faded[Math.round(0.5 * RATE) + 12]).toBeCloseTo(tone(1)[Math.round(0.5 * RATE) + 12], 6);
  });
});

describe("fitLength", () => {
  it("cuts a clip that runs past its length, and does not stretch a short one", () => {
    expect(fitLength(tone(3), RATE, 2.5)).toHaveLength(Math.round(2.5 * RATE));
    expect(fitLength(tone(2), RATE, 2.5)).toHaveLength(Math.round(2 * RATE));
  });
});

describe("gainFor and applyGain", () => {
  it("raises a clip to its target loudness when its peak allows", () => {
    expect(gainFor({ level: -30, peak: -12 }, { level: -24, peak: -3 })).toBeCloseTo(6, 6);
  });

  it("holds back when the peak would pass its limit", () => {
    expect(gainFor({ level: -30, peak: -6 }, { level: -20, peak: -3 })).toBeCloseTo(3, 6);
  });

  it("goes by the peak alone for a group that names no loudness", () => {
    expect(gainFor({ level: -40, peak: -15 }, { peak: -6 })).toBeCloseTo(9, 6);
  });

  it("applies a gain in dB", () => {
    expect(peak(applyGain(tone(0.1, 441, 0.25), 6.0206))).toBeCloseTo(0.5, 2);
  });
});

describe("crossfadeLoop", () => {
  it("makes a clip meet itself: the end runs into the start with no jump", () => {
    // 437 Hz does not fit a whole number of times: looped as it is, it clicks.
    const raw = tone(3, 437);
    const looped = crossfadeLoop(raw, RATE, 0.5);
    expect(looped).toHaveLength(raw.length - Math.round(0.5 * RATE));
    // Where the loop wraps, the next sample is the one the tail was faded towards.
    const step = Math.abs(looped[0] - looped[looped.length - 1]);
    let usual = 0;
    for (let i = 1000; i < 1200; i++) usual = Math.max(usual, Math.abs(looped[i + 1] - looped[i]));
    expect(step).toBeLessThanOrEqual(usual * 1.5);
  });

  it("keeps the level steady through the join for noise", () => {
    let seed = 3;
    const noise = Float32Array.from({ length: 4 * RATE }, () => (((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1) * 0.3);
    const looped = crossfadeLoop(noise, RATE, 1);
    const rms = (from, to) => Math.sqrt(looped.subarray(from, to).reduce((s, v) => s + v * v, 0) / (to - from));
    const join = rms(0, Math.round(0.5 * RATE));
    const middle = rms(2 * RATE, Math.round(2.5 * RATE));
    expect(Math.abs(20 * Math.log10(join / middle))).toBeLessThan(1.5);
  });
});

describe("limit", () => {
  const spiky = () => {
    // A quiet tone with three loud peaks, as speech has.
    const x = tone(2, 220, 0.2);
    for (const at of [0.5, 1.0, 1.5]) for (let i = 0; i < 40; i++) x[Math.round(at * RATE) + i] = 0.95 * Math.sin((Math.PI * i) / 40);
    return x;
  };

  it("holds every sample under the ceiling", async () => {
    const { limit } = await import("./dsp.mjs");
    expect(peak(limit(spiky(), RATE, -6))).toBeLessThanOrEqual(10 ** (-6 / 20) + 1e-6);
  });

  it("leaves the sound alone before a peak, and has all but let go a quarter of a second after one", async () => {
    const { limit } = await import("./dsp.mjs");
    const x = spiky();
    const y = limit(x, RATE, -6);
    // Well before the first peak: untouched.
    for (let i = Math.round(0.2 * RATE); i < Math.round(0.4 * RATE); i += 97) expect(y[i]).toBe(x[i]);
    // After each peak the gain comes back: within 3 percent by a quarter of a second.
    for (const at of [0.75, 1.25, 1.8]) {
      for (let i = Math.round(at * RATE); i < Math.round(at * RATE) + 60; i++) expect(Math.abs(y[i] - x[i])).toBeLessThanOrEqual(0.03 * Math.abs(x[i]) + 1e-7);
    }
  });

  it("moves nothing in time: the same length, and each peak where it was", async () => {
    const { limit } = await import("./dsp.mjs");
    const x = spiky();
    const y = limit(x, RATE, -6);
    expect(y).toHaveLength(x.length);
    const loudest = (z, from, to) => { let at = from; for (let i = from; i < to; i++) if (Math.abs(z[i]) > Math.abs(z[at])) at = i; return at; };
    const from = Math.round(0.95 * RATE), to = Math.round(1.05 * RATE);
    expect(Math.abs(loudest(y, from, to) - loudest(x, from, to))).toBeLessThanOrEqual(12);
  });

  it("does nothing at all to a clip that never reaches the ceiling", async () => {
    const { limit } = await import("./dsp.mjs");
    const x = tone(1, 220, 0.2);
    expect(Array.from(limit(x, RATE, -6))).toEqual(Array.from(x));
  });
});

describe("activeDb", () => {
  it("measures the level of the part of a clip that sounds, ignoring the silence round it", async () => {
    const { activeDb } = await import("./dsp.mjs");
    const sound = tone(0.3, 441, 0.5);
    const padded = new Float32Array(RATE);
    padded.set(sound, Math.round(0.2 * RATE));
    // A half-scale sine is about -9 dB RMS, however much silence is round it.
    expect(activeDb(padded, RATE)).toBeCloseTo(-9.03, 0);
    expect(activeDb(sound, RATE)).toBeCloseTo(-9.03, 0);
  });

  it("calls silence very quiet instead of failing", async () => {
    const { activeDb } = await import("./dsp.mjs");
    expect(activeDb(new Float32Array(RATE), RATE)).toBeLessThan(-100);
  });
});

describe("level", () => {
  it("brings a clip to its level, holding peaks under the ceiling", async () => {
    const { level, activeDb } = await import("./dsp.mjs");
    const x = tone(1, 441, 0.05);
    const out = level(x, RATE, { measured: activeDb(x, RATE), target: -20, peakDb: -3, limitDb: 6 });
    expect(activeDb(out, RATE)).toBeCloseTo(-20, 0);
    expect(peak(out)).toBeLessThanOrEqual(10 ** (-3 / 20) + 1e-6);
  });

  it("will not squash a clip by more than it is allowed: a spiky one stays under its level", async () => {
    const { level, activeDb } = await import("./dsp.mjs");
    const x = tone(1, 441, 0.01);
    for (let i = 0; i < 30; i++) x[5000 + i] = 0.9 * Math.sin((Math.PI * i) / 30);
    const out = level(x, RATE, { measured: activeDb(x, RATE), target: -10, peakDb: -3, limitDb: 6 });
    // The peak was at -0.9 dB: it may be raised to 6 dB over the ceiling of -3 and then held, no more.
    expect(peak(out)).toBeLessThanOrEqual(10 ** (-3 / 20) + 1e-6);
    expect(activeDb(out, RATE)).toBeLessThan(-10);
  });
});
