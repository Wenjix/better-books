import { describe, expect, it } from "vitest";
import { encodeWav, loopSeam, parseWav, peakDb, rmsDb } from "./wav.js";

const RATE = 22050;
const tone = (seconds: number, hz: number, level = 0.5, phase = 0): Float32Array =>
  Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => level * Math.sin(phase + (2 * Math.PI * hz * i) / RATE));

describe("parseWav and encodeWav", () => {
  it("reads back what was written: rate, length and samples", () => {
    const samples = tone(0.5, 440);
    const wav = parseWav(encodeWav(samples, RATE));
    expect(wav.sampleRate).toBe(RATE);
    expect(wav.channels).toBe(1);
    expect(wav.seconds).toBeCloseTo(0.5, 3);
    expect(wav.samples).toHaveLength(samples.length);
    expect(wav.samples[100]).toBeCloseTo(samples[100], 3);
  });

  it("mixes two channels down to one", () => {
    const bytes = encodeWav(tone(0.1, 440), RATE);
    // Rewrite the header as stereo: the same data is then half as many frames.
    const view = new DataView(bytes.buffer);
    view.setUint16(22, 2, true);
    view.setUint32(28, RATE * 4, true);
    view.setUint16(32, 4, true);
    const wav = parseWav(bytes);
    expect(wav.channels).toBe(2);
    expect(wav.samples).toHaveLength(Math.floor(Math.round(0.1 * RATE) / 2));
  });

  it("refuses a file that is not 16-bit PCM WAV, and says so", () => {
    expect(() => parseWav(new Uint8Array([1, 2, 3, 4]))).toThrow(/WAV/);
    const bytes = encodeWav(tone(0.1, 440), RATE);
    new DataView(bytes.buffer).setUint16(34, 24, true);
    expect(() => parseWav(bytes)).toThrow(/16-bit/);
  });
});

describe("levels", () => {
  it("measures a full-scale sine at 0 dB peak and about -3 dB RMS", () => {
    const full = tone(1, 440, 1);
    expect(peakDb(full)).toBeCloseTo(0, 1);
    expect(rmsDb(full)).toBeCloseTo(-3.01, 1);
  });

  it("measures half scale 6 dB lower", () => {
    expect(peakDb(tone(1, 440, 0.5))).toBeCloseTo(-6.02, 1);
  });

  it("calls silence very quiet instead of failing", () => {
    expect(peakDb(new Float32Array(100))).toBeLessThan(-100);
    expect(rmsDb(new Float32Array(100))).toBeLessThan(-100);
  });
});

describe("loopSeam", () => {
  it("passes a tone that holds a whole number of cycles: the end runs into the start", () => {
    // 441 Hz at 22050 Hz is exactly 50 samples a cycle.
    const seam = loopSeam(tone(2, 441), RATE);
    expect(seam.clean).toBe(true);
    expect(seam.jump).toBeLessThan(seam.typicalStep * 1.5);
  });

  it("fails a loop whose end and start do not meet: a click every time round", () => {
    // Cut mid-cycle: the last sample is near a crest and the first is zero.
    const samples = tone(2, 441).subarray(0, 2 * RATE - 12);
    const seam = loopSeam(samples, RATE);
    expect(seam.clean).toBe(false);
    expect(seam.reason).toMatch(/jump/);
  });

  it("fails a loop that is much louder at one end than the other", () => {
    const samples = tone(2, 441);
    for (let i = 0; i < samples.length; i++) samples[i] *= 0.05 + 0.95 * (i / samples.length);
    const seam = loopSeam(samples, RATE);
    expect(seam.clean).toBe(false);
    expect(seam.reason).toMatch(/level/);
  });

  it("fails a loop that begins or ends in silence: a gap every time round", () => {
    const samples = tone(2, 441);
    samples.fill(0, 0, Math.round(0.08 * RATE));
    const seam = loopSeam(samples, RATE);
    expect(seam.clean).toBe(false);
  });

  it("passes steady noise that was made to meet itself", () => {
    // Noise that is periodic over the buffer: the same recipe as a crossfaded loop.
    const n = 2 * RATE;
    const samples = new Float32Array(n);
    let seed = 7;
    const random = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    for (let k = 1; k <= 300; k++) {
      const phase = random() * Math.PI;
      const level = 0.02 * random();
      for (let i = 0; i < n; i++) samples[i] += level * Math.sin(phase + (2 * Math.PI * k * 5 * i) / n);
    }
    expect(loopSeam(samples, RATE).clean).toBe(true);
  });
});
