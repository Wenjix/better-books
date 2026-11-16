import { describe, expect, it } from "vitest";
import { SAMPLE_FOR, cannonIds, nextOf, readSounds } from "./samples.js";

describe("readSounds", () => {
  const manifest = {
    sounds: [
      { id: "pinch", group: "interface", file: "audio/pinch.mp3" },
      { id: "ambient_field", group: "ambient", file: "audio/ambient_field.wav", loop: true },
      { id: "cannon_2", group: "cannon", file: "audio/cannon_2.mp3" },
    ],
  };

  it("lists each sound the manifest names, with where its file is and whether it loops", () => {
    expect(readSounds(manifest)).toEqual([
      { id: "pinch", group: "interface", file: "audio/pinch.mp3", loop: false },
      { id: "ambient_field", group: "ambient", file: "audio/ambient_field.wav", loop: true },
      { id: "cannon_2", group: "cannon", file: "audio/cannon_2.mp3", loop: false },
    ]);
  });

  it("gives nothing for a manifest with no sounds, or for something that is not a manifest", () => {
    expect(readSounds({ narration: {} })).toEqual([]);
    expect(readSounds(null)).toEqual([]);
    expect(readSounds("oops")).toEqual([]);
  });

  it("leaves out an entry that is not whole, or whose file could reach outside the content folder", () => {
    const sounds = readSounds({
      sounds: [
        { id: "pinch" },
        { id: "note_open", group: "interface", file: "../secrets.mp3" },
        { id: "mark_place", group: "interface", file: "https://example.com/a.mp3" },
        { id: "page_turn", group: "page", file: "audio/page_turn.mp3" },
        42,
      ],
    });
    expect(sounds.map((s) => s.id)).toEqual(["page_turn"]);
  });
});

describe("the sounds the interface makes", () => {
  it("has a file for every one of them", () => {
    expect(SAMPLE_FOR).toEqual({
      pageTurn: "page_turn",
      lift: "plate_lift",
      open: "plate_open",
      close: "plate_close",
      pinch: "pinch",
      note: "note_open",
      mark: "mark_place",
    });
  });

  it("knows which of the loaded sounds are guns", () => {
    expect(cannonIds(["pinch", "cannon_3", "ambient_field", "cannon_1"])).toEqual(["cannon_1", "cannon_3"]);
  });
});

describe("nextOf", () => {
  it("picks one of the guns", () => {
    for (const r of [0, 0.3, 0.6, 0.999]) expect(nextOf(4, -1, () => r)).toBeGreaterThanOrEqual(0);
    expect(nextOf(4, -1, () => 0.999)).toBe(3);
  });

  it("never picks the same gun twice running when there is another", () => {
    for (let last = 0; last < 4; last++) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.999]) expect(nextOf(4, last, () => r)).not.toBe(last);
    }
  });

  it("has no choice with one gun, and none with none", () => {
    expect(nextOf(1, 0, () => 0.5)).toBe(0);
    expect(nextOf(0, -1, () => 0.5)).toBe(-1);
  });
});
