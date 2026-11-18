import { type Line, lineOfWord } from "./layout.js";
import { type Timing, timeOfWord, wordAt } from "./timing.js";

/** The part of HTMLAudioElement the narration needs. */
export interface AudioLike {
  currentTime: number;
  readonly paused: boolean;
  readonly ended?: boolean;
  play(): Promise<void>;
  pause(): void;
}

/**
 * Plays one narration clip and says how far through it we are.
 *
 * While the audio is really playing, its position is the truth, so the lit
 * line stays with the voice. If there is no audio, or the browser refuses to
 * play it, the narration keeps time by itself and the page still reads along
 * in silence: the experience never waits on sound.
 *
 * Time only moves in `update`, which the frame loop calls. When the headset
 * comes off the frame loop stops, so nothing here can run ahead.
 */
export class Narration {
  private clock = 0;
  private started = false;
  private paused = false;
  /** True once the audio element has confirmed that it is playing. */
  private audioRunning = false;

  constructor(
    private readonly timing: Timing,
    private readonly audio: AudioLike | null,
  ) {}

  /** Position in the clip, seconds. */
  get time(): number {
    return this.clock;
  }

  /** Index of the word being spoken. */
  get word(): number {
    return wordAt(this.timing, this.clock);
  }

  get isFinished(): boolean {
    return this.started && this.clock >= this.timing.duration;
  }

  get isPlaying(): boolean {
    return this.started && !this.paused && !this.isFinished;
  }

  reset(): void {
    this.pause();
    this.clock = 0;
    this.started = false;
  }

  start(): void {
    this.clock = 0;
    this.started = true;
    this.paused = false;
    this.playAudio();
  }

  pause(): void {
    if (!this.started) return;
    this.paused = true;
    this.audioRunning = false;
    this.audio?.pause();
  }

  /** Carry on, from `from` seconds if given. */
  resume(from = this.clock): void {
    if (!this.started) return;
    this.clock = Math.min(this.timing.duration, Math.max(0, from));
    this.paused = false;
    this.playAudio();
  }

  /** Move to a place in the clip. A paused narration stays paused there; a playing one carries on from it. */
  seek(time: number): void {
    if (!this.started) return;
    this.clock = Math.min(this.timing.duration, Math.max(0, time));
    if (!this.paused) this.playAudio();
  }

  /** Try the audio again after the browser blocked it. Call this from a user gesture. */
  retryAudio(): void {
    if (this.isPlaying && this.audio?.paused) this.playAudio();
  }

  update(dt: number): void {
    if (!this.isPlaying) return;
    const audio = this.audio;
    if (audio && this.audioRunning && !audio.paused && !audio.ended) {
      this.clock = audio.currentTime;
    } else {
      this.clock += dt;
    }
    this.clock = Math.min(this.timing.duration, this.clock);
  }

  private playAudio(): void {
    const audio = this.audio;
    if (!audio || this.isFinished) return;
    this.audioRunning = false;
    audio.currentTime = this.clock;
    audio.play().then(
      () => {
        this.audioRunning = !this.paused;
      },
      () => {
        // Blocked or interrupted. The clock in update() carries on without it.
        this.audioRunning = false;
      },
    );
  }
}

/** When the line being read at `time` began. Resuming from here repeats the line, not a fragment of it. */
export function lineStartTime(timing: Timing, lines: Line[], time: number): number {
  const line = lines[lineOfWord(lines, wordAt(timing, time))];
  return timeOfWord(timing, line.firstWord);
}
