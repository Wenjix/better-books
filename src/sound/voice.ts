import type { AudioLike } from "../book/narration.js";

/**
 * A clip spoken inside one plate, if its meta.json names one.
 *
 * It speaks once, after the plate has opened, and never over the page's
 * narration: it waits for that to finish. A note or an absence stops it where
 * it is and it carries on afterwards. If the browser will not play it, the
 * plate is simply silent; nothing waits on it.
 */
export class PlateVoice {
  private started = false;
  private done = false;
  private held = false;
  /** True from asking the clip to play until it is next stopped, so it is asked once. */
  private asked = false;

  constructor(private readonly audio: AudioLike) {}

  get isPlaying(): boolean {
    return this.started && !this.done && !this.held && !this.audio.paused;
  }

  /** Call every frame while the plate is open. `otherSpeaking` is the page's narration. */
  update(otherSpeaking: boolean): void {
    if (this.done || this.held) return;
    if (!this.started) {
      if (otherSpeaking) return;
      this.started = true;
    }
    if (this.audio.ended) {
      this.done = true;
      return;
    }
    if (this.audio.paused && !this.asked) {
      this.asked = true;
      this.audio.play().catch(() => {
        // A pause that lands while the ask is in flight rejects it just the
        // same: that was a hold, not a refusal, so it may be asked again.
        this.asked = false;
        if (!this.held) this.done = true; // Blocked or missing: this plate stays silent.
      });
    }
  }

  /** A note opened, or the reader left: stop where it is. False lets it carry on. */
  setHeld(held: boolean): void {
    this.held = held;
    if (held && this.started && !this.done) {
      this.audio.pause();
      this.asked = false;
    }
  }

  /** The plate is being left. The clip does not speak again. */
  stop(): void {
    this.done = true;
    this.audio.pause();
  }
}
