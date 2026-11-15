import { describe, expect, it } from "vitest";
import { PlateVoice } from "./voice.js";

function fakeAudio() {
  const audio = {
    paused: true,
    ended: false,
    currentTime: 0,
    plays: 0,
    refuse: false,
    play(): Promise<void> {
      audio.plays += 1;
      if (audio.refuse) return Promise.reject(new Error("blocked"));
      audio.paused = false;
      return Promise.resolve();
    },
    pause(): void {
      audio.paused = true;
    },
  };
  return audio;
}

describe("PlateVoice", () => {
  it("waits for the page's narration to finish before it speaks", () => {
    const audio = fakeAudio();
    const voice = new PlateVoice(audio);
    voice.update(true);
    expect(audio.plays).toBe(0);
    expect(voice.isPlaying).toBe(false);
    voice.update(false);
    expect(audio.plays).toBe(1);
    expect(voice.isPlaying).toBe(true);
    voice.update(false);
    expect(audio.plays).toBe(1);
  });

  it("stops for a note or an absence, and carries on afterwards", () => {
    const audio = fakeAudio();
    const voice = new PlateVoice(audio);
    voice.update(false);
    voice.setHeld(true);
    expect(audio.paused).toBe(true);
    voice.update(false);
    expect(audio.plays).toBe(1);
    voice.setHeld(false);
    voice.update(false);
    expect(audio.plays).toBe(2);
    expect(voice.isPlaying).toBe(true);
  });

  it("speaks once: it does not start again after it has ended or been stopped", () => {
    const audio = fakeAudio();
    const voice = new PlateVoice(audio);
    voice.update(false);
    audio.ended = true;
    audio.paused = true;
    voice.update(false);
    voice.update(false);
    expect(audio.plays).toBe(1);
    expect(voice.isPlaying).toBe(false);

    const other = fakeAudio();
    const stopped = new PlateVoice(other);
    stopped.update(false);
    stopped.stop();
    stopped.update(false);
    expect(other.paused).toBe(true);
    expect(other.plays).toBe(1);
  });

  it("stays silent, and never throws, when the browser will not play it", async () => {
    const audio = fakeAudio();
    audio.refuse = true;
    const voice = new PlateVoice(audio);
    voice.update(false);
    await Promise.resolve();
    await Promise.resolve();
    voice.update(false);
    expect(audio.plays).toBe(1);
    expect(voice.isPlaying).toBe(false);
  });
});
