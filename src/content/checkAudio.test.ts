import { describe, expect, it } from "vitest";
import type { ContentSource } from "./check.js";
import { AUDIO_BUDGET, checkAudio } from "./checkAudio.js";
import { encodeWav } from "./wav.js";

const text = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));
const RATE = 22050;
/** Two seconds of a tone that holds a whole number of cycles: it loops cleanly. */
const loop = (seconds = 2, level = 0.2): Uint8Array =>
  encodeWav(Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => level * Math.sin((2 * Math.PI * 441 * i) / RATE)), RATE);

type Files = Record<string, Uint8Array>;
const TUNABLES = { liftSeconds: 2.5 };

/** Content with a loop, a clip timed to a tunable, a click and a narration: all as they should be. */
function content(change: (files: Files, json: (file: string, edit: (value: any) => void) => void) => void = () => {}): { source: ContentSource; files: Files } {
  const files: Files = {
    "audio/ambient_field.wav": loop(),
    "audio/plate_lift.mp3": new Uint8Array(3000).fill(1),
    "audio/pinch.mp3": new Uint8Array(600).fill(2),
    "page.mp3": new Uint8Array(40000).fill(3),
    "page.timing.json": text({ duration: 44.6, anchors: [[0, 0], [0.5, 1], [1.2, 2]] }),
  };
  files["audio/sfx.json"] = text({
    groups: { ambient: { level: -24, peakDb: -3 }, transition: { level: -22, peakDb: -3 }, interface: { level: -26, peakDb: -6 } },
    sounds: [
      { id: "ambient_field", group: "ambient", seconds: 2, loop: true },
      { id: "plate_lift", group: "transition", secondsFrom: "liftSeconds" },
      { id: "pinch", group: "interface", seconds: 0.5 },
    ],
  });
  files["audio/narration.json"] = text({ level: { lufs: -18, peakDb: -1.5 }, clips: [{ id: "page", from: "book.page", audio: "page.mp3", timing: "page.timing.json" }] });
  const entry = (id: string, file: string, more: object) => ({ id, file, bytes: files[file].length, sha256: `hash-of-${file}`, ...more });
  files["audio/audio.json"] = text({
    narration: { tier: "creator", voice: "George", clips: [entry("page", "page.mp3", { seconds: 44.63, lufs: -18.5, peakDb: -2.5, timing: "page.timing.json" })] },
    sounds: [
      entry("ambient_field", "audio/ambient_field.wav", { seconds: 2, lufs: -24, peakDb: -14, level: -24 }),
      entry("plate_lift", "audio/plate_lift.mp3", { seconds: 2.43, lufs: -22.5, peakDb: -3.4, level: -22.5 }),
      entry("pinch", "audio/pinch.mp3", { seconds: 0.48, lufs: null, peakDb: -7.1, level: -26.6 }),
    ],
  });
  const json = (file: string, edit: (value: any) => void): void => {
    const value = JSON.parse(new TextDecoder().decode(files[file]));
    edit(value);
    files[file] = text(value);
  };
  change(files, json);
  return {
    files,
    source: { read: (file) => files[file] ?? null, plates: () => [], digest: (file) => (files[file] ? `hash-of-${file}` : null) },
  };
}

const problems = (change?: Parameters<typeof content>[0]): string => checkAudio(content(change).source, TUNABLES, 3, "page.mp3").join("\n");

describe("checkAudio", () => {
  it("finds nothing wrong with audio that is as it should be", () => {
    expect(problems()).toBe("");
  });

  it("has nothing to say about content with no audio pass in it", () => {
    expect(checkAudio({ read: () => null, plates: () => [] })).toEqual([]);
  });

  it("says so when the audio has not been generated at all", () => {
    expect(problems((f) => delete f["audio/audio.json"])).toMatch(/audio\.json.*missing.*npm run/);
  });

  it("fails a sound that is wanted but was never made", () => {
    expect(problems((_f, json) => json("audio/audio.json", (m) => m.sounds.pop()))).toMatch(/"pinch" has no generated file/);
  });

  it("fails a file that is listed but not there", () => {
    expect(problems((f) => delete f["audio/pinch.mp3"])).toMatch(/audio\/pinch\.mp3: is missing/);
  });

  it("fails a file that was swapped after it was measured: the recorded level would be of something else", () => {
    expect(problems((f) => (f["audio/pinch.mp3"] = new Uint8Array(601)))).toMatch(/pinch\.mp3: is not the file that was measured/);
    const swapped = content();
    swapped.source.digest = (file) => (file === "page.mp3" ? "another-hash" : `hash-of-${file}`);
    expect(checkAudio(swapped.source, TUNABLES, 3, "page.mp3").join("\n")).toMatch(/page\.mp3: is not the file that was measured/);
  });

  it("fails a clip that outlasts the movement it goes with, by the tunable's own name", () => {
    expect(checkAudio(content().source, { liftSeconds: 2 }, 3, "page.mp3").join("\n")).toMatch(/plate_lift\.mp3: lasts 2\.43 s.*should last 2 s \(liftSeconds\)/);
  });

  it("fails a clip far shorter than its movement, and one whose tunable does not exist", () => {
    expect(checkAudio(content().source, { liftSeconds: 6 }, 3, "page.mp3").join("\n")).toMatch(/should last 6 s/);
    expect(checkAudio(content().source, {}, 3, "page.mp3").join("\n")).toMatch(/no tunable "liftSeconds"/);
  });

  it("fails a sound that is off its group's level, or over its peak", () => {
    expect(problems((_f, json) => json("audio/audio.json", (m) => (m.sounds[2].level = -35)))).toMatch(/pinch\.mp3: its level is -35 dB; group "interface" is set at -26/);
    expect(problems((_f, json) => json("audio/audio.json", (m) => (m.sounds[1].peakDb = -1)))).toMatch(/plate_lift\.mp3: peaks at -1 dB/);
  });

  it("fails a loop shipped as MP3", () => {
    const found = problems((f, json) => {
      f["audio/ambient_field.mp3"] = new Uint8Array(900);
      json("audio/audio.json", (m) => Object.assign(m.sounds[0], { file: "audio/ambient_field.mp3", bytes: 900 }));
    });
    expect(found).toMatch(/ambient_field\.mp3: a loop must be a WAV file/);
  });

  it("fails a loop that does not meet itself", () => {
    const found = problems((f, json) => {
      // Cut mid-cycle: a click every time round.
      const samples = Float32Array.from({ length: 2 * RATE - 12 }, (_, i) => 0.2 * Math.sin((2 * Math.PI * 441 * i) / RATE));
      f["audio/ambient_field.wav"] = encodeWav(samples, RATE);
      json("audio/audio.json", (m) => (m.sounds[0].bytes = f["audio/ambient_field.wav"].length));
    });
    expect(found).toMatch(/ambient_field\.wav: does not loop cleanly.*jump/);
  });

  it("fails narration that is off its level or over its peak", () => {
    expect(problems((_f, json) => json("audio/audio.json", (m) => (m.narration.clips[0].lufs = -21.9)))).toMatch(/page\.mp3: is at -21\.9 LUFS/);
    expect(problems((_f, json) => json("audio/audio.json", (m) => (m.narration.clips[0].peakDb = -1)))).toMatch(/page\.mp3: peaks at -1 dB/);
  });

  it("fails narration made on a free account", () => {
    expect(problems((_f, json) => json("audio/audio.json", (m) => (m.narration.tier = "free")))).toMatch(/free account/);
  });

  it("fails a timing file that is not this reading's: a placeholder, the wrong length, or not one anchor a word", () => {
    expect(problems((f) => (f["page.timing.json"] = text({ placeholder: true, duration: 44.6, anchors: [[0, 0], [1, 1], [2, 2]] })))).toMatch(/still the placeholder timing/);
    expect(problems((f) => (f["page.timing.json"] = text({ duration: 43, anchors: [[0, 0], [1, 1], [2, 2]] })))).toMatch(/says the clip lasts 43 s, but page\.mp3 lasts 44\.63 s/);
    expect(problems((f) => (f["page.timing.json"] = text({ duration: 44.6, anchors: [[0, 0], [1, 2]] })))).toMatch(/2 anchors for a text of 3 words/);
  });

  it("fails a page that plays some other file than the narration made for it", () => {
    expect(checkAudio(content().source, TUNABLES, 3, "page.wav").join("\n")).toMatch(/page\.audio names page\.wav, but the narration generated for the page is page\.mp3/);
  });

  it("fails audio that has grown past its budget", () => {
    const found = problems((f, json) => {
      f["page.mp3"] = new Uint8Array(AUDIO_BUDGET + 1);
      json("audio/audio.json", (m) => (m.narration.clips[0].bytes = AUDIO_BUDGET + 1));
    });
    expect(found).toMatch(/budget is about 3 MB/);
  });
});
