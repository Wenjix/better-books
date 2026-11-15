import { describe, expect, it } from "vitest";
import { evenTiming, parseTiming, timeOfWord, wordAt } from "./timing.js";

// Twelve words. Word 0 starts at 1 s, word 8 at 5 s, the clip ends at 10 s.
const timing = parseTiming({ duration: 10, anchors: [[1, 0], [5, 8]] }, 12);

describe("wordAt", () => {
  it("is the first word before speech begins", () => {
    expect(wordAt(timing, 0)).toBe(0);
  });
  it("interpolates between two anchors", () => {
    expect(wordAt(timing, 3)).toBe(4);
  });
  it("interpolates from the last anchor to the end of the clip", () => {
    expect(wordAt(timing, 7.5)).toBe(10);
  });
  it("is the last word at and after the end", () => {
    expect(wordAt(timing, 10)).toBe(11);
    expect(wordAt(timing, 99)).toBe(11);
  });
});

describe("timeOfWord", () => {
  it("returns the anchor time for an anchored word", () => {
    expect(timeOfWord(timing, 0)).toBe(1);
    expect(timeOfWord(timing, 8)).toBe(5);
  });
  it("interpolates for words between anchors", () => {
    expect(timeOfWord(timing, 4)).toBeCloseTo(3);
    expect(timeOfWord(timing, 10)).toBeCloseTo(7.5);
  });
  it("round-trips with wordAt for every word", () => {
    const uneven = parseTiming({ duration: 44.3, anchors: [[0.6, 0], [7.1, 16], [31.9, 81]] }, 106);
    for (let word = 0; word < 106; word++) {
      expect(wordAt(uneven, timeOfWord(uneven, word))).toBe(word);
    }
  });
});

describe("parseTiming", () => {
  const bad = (raw: unknown) => () => parseTiming(raw, 12);
  it("rejects a file that is not a timing object", () => {
    expect(bad(null)).toThrow(/timing/i);
    expect(bad({ duration: 10 })).toThrow(/anchors/i);
  });
  it("rejects a first anchor that is not word 0", () => {
    expect(bad({ duration: 10, anchors: [[1, 2]] })).toThrow(/word 0/i);
  });
  it("rejects times or words that do not increase", () => {
    expect(bad({ duration: 10, anchors: [[1, 0], [1, 4]] })).toThrow(/increase/i);
    expect(bad({ duration: 10, anchors: [[1, 0], [2, 0]] })).toThrow(/increase/i);
  });
  it("rejects an anchor past the last word or past the end of the clip", () => {
    expect(bad({ duration: 10, anchors: [[1, 0], [2, 12]] })).toThrow(/12 words/i);
    expect(bad({ duration: 10, anchors: [[1, 0], [10, 5]] })).toThrow(/duration/i);
  });
});

describe("evenTiming", () => {
  it("paces the words evenly when there is no timing file to go by", () => {
    const timing = evenTiming(105);
    expect(timing.wordCount).toBe(105);
    expect(timing.anchors[0]).toEqual([0.6, 0]);
    // 150 words a minute, with a little quiet at each end.
    expect(timing.duration).toBeCloseTo(0.6 + (105 / 150) * 60 + 0.8, 5);
    expect(wordAt(timing, 0)).toBe(0);
    expect(wordAt(timing, timing.duration)).toBe(104);
    expect(wordAt(timing, 0.6 + 21)).toBeGreaterThan(48);
    expect(wordAt(timing, 0.6 + 21)).toBeLessThan(56);
  });
});
