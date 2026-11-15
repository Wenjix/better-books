import { describe, expect, it } from "vitest";
import { breakLines } from "./layout.js";
import { type AudioLike, Narration, lineStartTime } from "./narration.js";
import { parseTiming } from "./timing.js";

const timing = parseTiming({ duration: 10, anchors: [[0, 0]] }, 10); // one word a second

class FakeAudio implements AudioLike {
  currentTime = 0;
  paused = true;
  ended = false;
  blocked = false;
  play(): Promise<void> {
    if (this.blocked) return Promise.reject(new Error("NotAllowedError"));
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  /** Stand-in for the browser playing the clip. */
  advance(seconds: number): void {
    if (!this.paused) this.currentTime += seconds;
  }
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("Narration without audio", () => {
  it("does not move before it is started", () => {
    const n = new Narration(timing, null);
    n.update(3);
    expect(n.time).toBe(0);
    expect(n.isPlaying).toBe(false);
  });

  it("keeps time on its own clock", () => {
    const n = new Narration(timing, null);
    n.start();
    n.update(1.5);
    expect(n.time).toBe(1.5);
    expect(n.word).toBe(1);
  });

  it("stops at the end of the clip", () => {
    const n = new Narration(timing, null);
    n.start();
    n.update(100);
    expect(n.time).toBe(10);
    expect(n.isFinished).toBe(true);
    n.update(1);
    expect(n.time).toBe(10);
  });

  it("holds its place while paused and carries on from a given time", () => {
    const n = new Narration(timing, null);
    n.start();
    n.update(4.5);
    n.pause();
    n.update(30);
    expect(n.time).toBe(4.5);
    n.resume(4);
    n.update(1);
    expect(n.time).toBe(5);
  });
});

describe("Narration with audio", () => {
  it("follows the audio while it is playing", async () => {
    const audio = new FakeAudio();
    const n = new Narration(timing, audio);
    n.start();
    await settle();
    audio.advance(2);
    n.update(0.016);
    expect(n.time).toBe(2);
  });

  it("falls back to its own clock when the browser blocks playback", async () => {
    const audio = new FakeAudio();
    audio.blocked = true;
    const n = new Narration(timing, audio);
    n.start();
    await settle();
    n.update(1);
    expect(n.time).toBe(1);
    expect(n.isPlaying).toBe(true);
  });

  it("starts blocked audio from the current position on a retry", async () => {
    const audio = new FakeAudio();
    audio.blocked = true;
    const n = new Narration(timing, audio);
    n.start();
    await settle();
    n.update(3);
    audio.blocked = false;
    n.retryAudio();
    await settle();
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(3);
  });

  it("pauses the audio, then seeks and plays it on resume", async () => {
    const audio = new FakeAudio();
    const n = new Narration(timing, audio);
    n.start();
    await settle();
    audio.advance(6);
    n.update(0.016);
    n.pause();
    expect(audio.paused).toBe(true);
    n.resume(4);
    await settle();
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(4);
    audio.advance(1);
    n.update(0.016);
    expect(n.time).toBe(5);
  });

  it("carries on with its own clock if the audio runs out before the timing does", async () => {
    const audio = new FakeAudio();
    const n = new Narration(timing, audio);
    n.start();
    await settle();
    audio.advance(8);
    n.update(0.016);
    audio.ended = true;
    n.update(1);
    expect(n.time).toBe(9);
  });

  it("does not restart audio that is paused when a retry is asked for", async () => {
    const audio = new FakeAudio();
    const n = new Narration(timing, audio);
    n.start();
    await settle();
    n.pause();
    n.retryAudio();
    await settle();
    expect(audio.paused).toBe(true);
  });
});

describe("Narration.seek", () => {
  it("moves a paused narration to a place without starting it", async () => {
    const audio = new FakeAudio();
    const n = new Narration(timing, audio);
    n.start();
    await settle();
    n.pause();
    n.seek(6.5);
    await settle();
    expect(n.time).toBe(6.5);
    expect(n.isPlaying).toBe(false);
    expect(audio.paused).toBe(true);
    // When it is let go, it carries on from there.
    n.resume();
    await settle();
    expect(audio.currentTime).toBe(6.5);
    expect(audio.paused).toBe(false);
  });

  it("moves a playing narration and keeps it playing", async () => {
    const audio = new FakeAudio();
    const n = new Narration(timing, audio);
    n.start();
    await settle();
    n.seek(3);
    await settle();
    expect(n.isPlaying).toBe(true);
    expect(audio.currentTime).toBe(3);
    audio.advance(1);
    n.update(0.016);
    expect(n.time).toBe(4);
  });

  it("keeps inside the clip, and does nothing before the narration has started", () => {
    const n = new Narration(timing, null);
    n.seek(5);
    expect(n.time).toBe(0);
    n.start();
    n.seek(99);
    expect(n.time).toBe(10);
  });
});

describe("lineStartTime", () => {
  // Ten one-letter words, three to a line: lines start at words 0, 3, 6 and 9.
  const lines = breakLines(["a b c d e f g h i j"], 5, (t) => t.length);
  it("is when the line being read began", () => {
    expect(lineStartTime(timing, lines, 4.7)).toBe(3);
    expect(lineStartTime(timing, lines, 8.2)).toBe(6);
  });
  it("is the start of the clip while the first line is being read", () => {
    expect(lineStartTime(timing, lines, 1.9)).toBe(0);
  });
});
