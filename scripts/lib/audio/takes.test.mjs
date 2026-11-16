import { describe, expect, it } from "vitest";
import { latestTake, nextIndex, nextTake, sameRequest, takeName } from "./takes.mjs";

describe("narration takes", () => {
  const base = "page__George__eleven_multilingual_v2__ab12cd34";

  it("names the first reading plainly and later ones by number", () => {
    expect(takeName(base, 1)).toBe(base);
    expect(takeName(base, 2)).toBe(`${base}__t2`);
  });

  it("finds the latest reading of a request among the files kept", () => {
    expect(latestTake([], base)).toBe(0);
    expect(latestTake([`${base}.mp3`, `${base}.json`], base)).toBe(1);
    expect(latestTake([`${base}.mp3`, `${base}.json`, `${base}__t2.mp3`, `${base}__t2.json`, `${base}__t3.mp3`, `${base}__t3.json`], base)).toBe(3);
  });

  it("counts a reading only if it is whole: its sound and its times", () => {
    // A run stopped after saving the sound of take 2 and before saving its times.
    const kept = [`${base}.mp3`, `${base}.json`, `${base}__t2.mp3`];
    expect(latestTake(kept, base)).toBe(1);
    // With only half a reading there is none to reuse.
    expect(latestTake([`${base}.mp3`], base)).toBe(0);
    expect(latestTake([`${base}.json`], base)).toBe(0);
  });

  it("numbers a fresh reading past every file there is, half-made ones included, so nothing is written over", () => {
    expect(nextTake([], base)).toBe(1);
    expect(nextTake([`${base}.mp3`, `${base}.json`], base)).toBe(2);
    expect(nextTake([`${base}.mp3`, `${base}.json`, `${base}__t2.mp3`], base)).toBe(3);
    expect(nextTake([`${base}__t4.json`], base)).toBe(5);
  });

  it("does not mistake another request's files for this one's", () => {
    const others = ["page__George__eleven_multilingual_v2__ffffffff.mp3", "page__George__eleven_multilingual_v2__ffffffff.json", "page__Bill__eleven_multilingual_v2__ab12cd34__t4.mp3", "page__Bill__eleven_multilingual_v2__ab12cd34__t4.json"];
    expect(latestTake(others, base)).toBe(0);
    expect(nextTake(others, base)).toBe(1);
  });

  it("so a fresh reading is kept beside the earlier one, never over it", () => {
    const kept = [`${base}.mp3`, `${base}.json`];
    const fresh = takeName(base, nextTake(kept, base));
    expect(fresh).not.toBe(base);
    expect(kept).not.toContain(`${fresh}.mp3`);
  });
});

describe("sound-effect takes", () => {
  const wanted = { prompt: "Very soft small wooden click", seconds: 0.5, loop: false, promptInfluence: 0.4 };
  const made = { id: "pinch", model: "eleven_text_to_sound_v2", format: "mp3_44100_192", ...wanted };

  it("knows a take that was made for what is wanted now", () => {
    expect(sameRequest(made, wanted)).toBe(true);
  });

  it("knows a take made for another description, length, loop setting or influence", () => {
    expect(sameRequest({ ...made, prompt: "Soft wooden click" }, wanted)).toBe(false);
    expect(sameRequest({ ...made, seconds: 1 }, wanted)).toBe(false);
    expect(sameRequest({ ...made, loop: true }, wanted)).toBe(false);
    expect(sameRequest({ ...made, promptInfluence: 0.8 }, wanted)).toBe(false);
    expect(sameRequest(null, wanted)).toBe(false);
  });

  it("numbers a new take after every take there is, stale or not, so no file is written over", () => {
    expect(nextIndex([], "pinch", "v2")).toBe(1);
    expect(nextIndex(["pinch__v2__v1.mp3", "pinch__v2__v2.mp3", "pinch__v3__v7.mp3", "pinch__v2__v2.json"], "pinch", "v2")).toBe(3);
    expect(nextIndex(["pinch__v2__v1.mp3", "pinch__v2__v5.mp3"], "pinch", "v2")).toBe(6);
  });
});
