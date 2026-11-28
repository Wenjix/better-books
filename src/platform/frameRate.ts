import type { World } from "@iwsdk/core";
import { TUNABLES } from "../tunables.js";
import { problems } from "./problems.js";

/**
 * Keeps the headset at a frame rate the scene can hold.
 *
 * A headset's browser picks the session's rate (72 or 90 a second on today's
 * headsets). If the page cannot draw that often, the system fills in the
 * missing frames itself, which shows as stutter. A steady lower rate is
 * better than a higher one that is missed. So when frames have been arriving
 * late for several seconds, this asks the session for the lowest rate it may
 * (never less than 72) and watches again. If frames arrive on time there, it
 * stays. If they are late there too and come no sooner than before, the lower
 * rate was no help, and it goes back. Then it is done: at most one trial in a
 * session, decided on what was measured.
 *
 * Nothing happens while frames arrive on time, or where a session's rate
 * cannot be changed.
 *
 * ?targetFrameRate=90 asks for a rate at the start of a session, to judge it
 * on a headset; left at 0 the headset's own choice stands.
 */

/** The lowest rate ever asked for, frames a second. */
export const FRAME_RATE_FLOOR = 72;
/** Frames are judged a few seconds at a time. */
const WINDOW_SECONDS = 3;
/** A frame this many times its proper length has missed a refresh. */
const LATE = 1.5;
/** More than this share of a window's frames late, and the window is a bad one. */
const LATE_SHARE = 0.2;
/** This many bad windows running, and the rate is too high for the scene. */
const BAD_WINDOWS = 2;
/** A gap this long is a pause (the headset came off, the system menu), not a slow frame. Seconds. */
const PAUSE = 0.25;
/** Shaders compile and textures arrive in the first moments, and a new rate takes a moment to settle: not measured. Seconds. */
const GRACE = 2;
/** At the lower rate a frame must come at least this much sooner than it did, or the lower rate is no help. */
const SOONER = 0.97;

export class FrameRateGovernor {
  private current: number;
  /** The least the headset supports at or above the floor: the only rate ever tried. */
  private readonly lowest: number | undefined;
  /** At the rate the session came with; at the lowest, to see whether it holds; or decided. */
  private stage: "watching" | "trying" | "settled" = "watching";
  /** The rate that proved too high, and how long a frame took there on average, seconds. */
  private origin = 0;
  private originFrame = 0;
  private elapsed = 0;
  private frames = 0;
  private late = 0;
  /** The bad windows running, and the time and frames in them. */
  private bad = 0;
  private badTime = 0;
  private badFrames = 0;
  private grace = GRACE;

  /** `rate` is the session's present rate; `supported` every rate it can be asked for. */
  constructor(rate: number, supported: ArrayLike<number>, floor = FRAME_RATE_FLOOR) {
    this.current = rate;
    const allowed = Array.from(supported).filter((r) => r >= floor);
    this.lowest = allowed.length > 0 ? Math.min(...allowed) : undefined;
  }

  /** The rate the frames are measured against. */
  get rate(): number {
    return this.current;
  }

  /** Forget the frames measured so far, after a pause. What has been decided stands. */
  reset(): void {
    this.elapsed = this.frames = this.late = 0;
    this.bad = this.badTime = this.badFrames = 0;
    this.grace = GRACE;
  }

  /**
   * One frame took `dt` seconds. Returns a rate to ask the session for, when
   * what has been measured calls for a change, and null otherwise.
   */
  sample(dt: number): number | null {
    if (this.stage === "settled" || !(dt > 0)) return null;
    if (dt > PAUSE) {
      this.reset();
      return null;
    }
    if (this.grace > 0) {
      this.grace -= dt;
      return null;
    }
    this.elapsed += dt;
    this.frames += 1;
    if (dt > LATE / this.current) this.late += 1;
    if (this.elapsed < WINDOW_SECONDS) return null;

    const badWindow = this.late / this.frames > LATE_SHARE;
    if (badWindow) {
      this.bad += 1;
      this.badTime += this.elapsed;
      this.badFrames += this.frames;
    } else {
      this.bad = this.badTime = this.badFrames = 0;
    }
    this.elapsed = this.frames = this.late = 0;
    if (this.stage === "trying" && !badWindow) {
      // Frames arrive on time at the lower rate: it holds.
      this.stage = "settled";
      return null;
    }
    if (this.bad < BAD_WINDOWS) return null;

    const frame = this.badTime / this.badFrames;
    this.reset();
    if (this.stage === "watching") {
      if (this.lowest === undefined || this.lowest >= this.current) {
        // Already as low as may be asked for.
        this.stage = "settled";
        return null;
      }
      this.stage = "trying";
      this.origin = this.current;
      this.originFrame = frame;
      this.current = this.lowest;
      return this.lowest;
    }
    // Late at the lower rate too. It stays only if its frames at least come sooner than they did.
    this.stage = "settled";
    if (frame < this.originFrame * SOONER) return null;
    this.current = this.origin;
    return this.origin;
  }
}

/** The rate to ask a new session for: the one wanted, if it is supported and not below the floor. */
export function requestedRate(wanted: number, supported: ArrayLike<number> | undefined, floor = FRAME_RATE_FLOOR): number | null {
  if (!(wanted >= floor) || !supported) return null;
  return Array.from(supported).includes(wanted) ? wanted : null;
}

/** The parts of a session this needs. Older browsers have none of them. */
type RateSession = XRSession & {
  readonly frameRate?: number;
  readonly supportedFrameRates?: Float32Array;
  updateTargetFrameRate?(rate: number): Promise<void>;
};

/**
 * Watch each headset session's frames, and change its rate if what is measured calls for it.
 * `eachFrame` is called once a frame from the render loop.
 */
export function followFrameRate(world: World, eachFrame: Set<(dt: number) => void>): void {
  let session: RateSession | null = null;
  let governor: FrameRateGovernor | null = null;
  let last = 0;
  /** A change has been asked for and not yet answered: nothing is measured meanwhile. */
  let asking = false;
  /** This session is left as it is: the headset refused a change, or the one trial has been made. */
  let stopped = false;
  /** The session's one trial has begun: nothing may begin another. */
  let tried = false;

  const ask = (to: RateSession, rate: number, why: string): void => {
    if (!to.updateTargetFrameRate) return;
    asking = true;
    void to
      .updateTargetFrameRate(rate)
      .then(() => problems.note(`The frame rate is now ${rate} a second: ${why}.`))
      .catch((err) => {
        if (to === session) stopped = true;
        problems.note(`The headset would not change its frame rate to ${rate}.`, err);
      })
      .finally(() => {
        if (to !== session) return;
        asking = false;
        last = 0;
      });
  };

  eachFrame.add(() => {
    const now = performance.now();
    const current = world.renderer.xr.getSession() as RateSession | null;
    if (current !== session) {
      session = current;
      governor = null;
      last = 0;
      asking = stopped = tried = false;
      const wanted = session && requestedRate(TUNABLES.targetFrameRate, session.supportedFrameRates);
      if (session && wanted && wanted !== session.frameRate) ask(session, wanted, "it was asked for from the address");
    }
    if (!session?.updateTargetFrameRate || !session.supportedFrameRates || asking || stopped) return;
    // The rate is only known once the session is drawing.
    const rate = session.frameRate;
    if (typeof rate !== "number" || !(rate > 0)) return;
    if (!governor || governor.rate !== rate) {
      // A rate that is not the one last asked for was set from outside: by the address, by the system,
      // or by a headset that answered a request with some other rate. Before the trial, measuring starts
      // afresh against it. After, it stands: a session gets one trial, and is not asked over and over.
      if (tried) {
        stopped = true;
        return;
      }
      governor = new FrameRateGovernor(rate, session.supportedFrameRates);
    }

    const dt = last > 0 ? (now - last) / 1000 : 0;
    last = now;
    // Frames under the system menu are the system's to pace, not a measure of this scene.
    if (session.visibilityState !== "visible") {
      governor.reset();
      return;
    }
    const next = governor.sample(dt);
    if (next === null) return;
    tried = true;
    ask(session, next, next < rate ? "frames were arriving late" : "the lower rate was no better");
  });
}
