import { SRGBColorSpace, VideoTexture } from "three";
import { contentUrl } from "../content/content.js";
import { DEADLINES, withTimeout } from "../content/timeout.js";
import type { Walkin } from "./meta.js";
import { frameAt } from "./motion.js";

/**
 * A plate's walk-in clip: fetched, held at its first frame, played once.
 *
 * It is a silent video element and the texture made from it. The clip is
 * fetched only when a plate that has one is opened and the walk-in is on
 * offer, and it must arrive within its deadline, or the walk-in is simply not
 * offered. Nothing else waits on it.
 */
export class WalkinClip {
  readonly texture: VideoTexture;
  /** The clip would not play. The walk-in ends at once instead of holding on a still frame. */
  failed = false;

  private lastFrame = -1;
  private held = false;
  private playing = false;

  private constructor(
    readonly plateId: string,
    readonly walkin: Walkin,
    private readonly video: HTMLVideoElement,
  ) {
    this.texture = new VideoTexture(video);
    this.texture.colorSpace = SRGBColorSpace;
  }

  /** Fetch the clip and have its first frame ready to draw. Fails if it cannot be had in time. */
  static async load(plateId: string, walkin: Walkin): Promise<WalkinClip> {
    const video = document.createElement("video");
    // Silent, and never taken full screen by a phone: it is a texture, not a player.
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const ready = new Promise<void>((resolve, reject) => {
      video.addEventListener("canplaythrough", () => resolve(), { once: true });
      video.addEventListener("error", () => reject(new Error(video.error?.message || "the clip could not be read")), { once: true });
    });
    video.src = contentUrl(`plates/${plateId}/${walkin.file}`);
    video.load();
    try {
      await withTimeout(ready, DEADLINES.walkin, "the walk-in clip");
    } catch (err) {
      // Let go of the request: a clip that is too late is not wanted any more.
      video.removeAttribute("src");
      video.load();
      throw err;
    }
    return new WalkinClip(plateId, walkin, video);
  }

  /** Where the clip has got to, seconds. */
  get time(): number {
    return this.video.currentTime;
  }

  get ended(): boolean {
    return this.video.ended;
  }

  /** Whether it goes round again by itself when it ends. */
  get looping(): boolean {
    return this.video.loop;
  }

  /** Back to the first frame, and still. */
  rewind(): void {
    this.playing = false;
    this.video.pause();
    this.video.loop = false;
    this.video.currentTime = 0;
    this.lastFrame = -1;
  }

  /** Play from the first frame: once, or round and round. */
  start(loop: boolean): void {
    this.video.loop = loop;
    this.playing = true;
    this.failed = false;
    if (!this.held) this.play();
  }

  /** Stop on the frame it has reached. */
  stop(): void {
    this.playing = false;
    this.video.pause();
  }

  /** Nobody is watching (the headset is off, or the first page is up): the clip waits, and carries on after. */
  setHeld(held: boolean): void {
    if (held === this.held) return;
    this.held = held;
    if (!this.playing) return;
    if (held) this.video.pause();
    else this.play();
  }

  /**
   * Call every frame. The clip's picture goes to the screen once for each of
   * its own frames: a headset draws three times as often as the clip changes.
   * This does not lean on the browser telling us a frame has come, which not
   * every browser does while a headset session is running.
   */
  update(): void {
    if (this.video.readyState < 2) return;
    const frame = frameAt(this.video.currentTime, this.walkin.fps);
    if (frame === this.lastFrame) return;
    this.lastFrame = frame;
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.playing = false;
    this.video.pause();
    this.video.removeAttribute("src");
    this.video.load();
    this.texture.dispose();
  }

  private play(): void {
    this.video.play().catch((err: unknown) => {
      // A pause that came before the play had begun is not a failure.
      if ((err as { name?: string })?.name === "AbortError") return;
      this.failed = true;
    });
  }
}
