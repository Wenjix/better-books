import { describe, expect, it } from "vitest";
import { audioCredits } from "./audioCredits.js";

describe("audioCredits", () => {
  const manifest = { service: "ElevenLabs", narration: { voice: "George", model: "eleven_multilingual_v2", clips: [{ id: "page" }] }, sounds: [{ id: "pinch" }, { id: "ambient_field" }] };

  it("says the narration is a synthetic voice, and names the voice and what made it", () => {
    const [narration] = audioCredits(manifest);
    expect(narration).toMatch(/synthetic voice/);
    expect(narration).toContain("George");
    expect(narration).toContain("ElevenLabs");
  });

  it("says the sound effects were generated, and with what", () => {
    const lines = audioCredits(manifest);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/generated with ElevenLabs/);
  });

  it("says only what is true of the build: no narration line without narration, no effects line without effects", () => {
    expect(audioCredits({ ...manifest, narration: null })).toHaveLength(1);
    expect(audioCredits({ ...manifest, narration: null })[0]).toMatch(/generated with/);
    expect(audioCredits({ ...manifest, sounds: [] })).toHaveLength(1);
    expect(audioCredits({ ...manifest, sounds: [] })[0]).toMatch(/synthetic voice/);
  });

  it("says nothing when there is no record of generated audio", () => {
    expect(audioCredits(null)).toEqual([]);
    expect(audioCredits({})).toEqual([]);
    expect(audioCredits("oops")).toEqual([]);
  });
});
