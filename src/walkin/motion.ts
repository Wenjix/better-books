import { ease } from "../relief/math.js";

/**
 * How the walk-in moves, as arithmetic.
 *
 * The clip has no depth of its own in this build: it plays on the canvas with
 * the relief smoothed away. To give the step forward some body, the canvas
 * itself grows a little while the clip plays.
 */

/** The most the canvas may grow while the clip plays, as a share of its size. */
export const WALKIN_GROW_LIMIT = 0.3;

/**
 * The size of the canvas against its own, `progress` of the way through the
 * clip (0 to 1), when it is to grow by `grow` in all (0.15 is fifteen per
 * cent). It starts and ends gently. It never grows past the limit and never
 * shrinks.
 */
export function canvasGrowth(progress: number, grow: number): number {
  const amount = Number.isFinite(grow) ? Math.min(WALKIN_GROW_LIMIT, Math.max(0, grow)) : 0;
  return 1 + amount * ease(progress);
}

/** Which of the clip's frames is showing at `time` seconds. */
export function frameAt(time: number, fps: number): number {
  return Math.max(0, Math.floor(time * fps + 1e-6));
}

/** If the clip stops arriving, the walk-in ends this long after it should have: the reader is never left waiting. */
export const STALL_GRACE_SECONDS = 3;

/**
 * Whether the clip is over: it says so, it has reached its last frame, or it
 * has stalled for longer than the grace. `waited` is the time since it was
 * started, by the build's own clock.
 */
export function clipEnded(now: { seconds: number; fps: number; time: number; ended: boolean; waited: number }): boolean {
  if (now.ended) return true;
  if (now.time >= now.seconds - 1 / Math.max(1, now.fps) - 1e-3) return true;
  return now.waited > now.seconds + STALL_GRACE_SECONDS;
}

/** How long stepping in and stepping back take, seconds. */
export const WALKIN_IN_SECONDS = 1.4;
export const WALKIN_OUT_SECONDS = 1.6;

/**
 * Stepping in, for progress 0 to 1: the relief smooths away first, then the
 * clip's first frame, which is the picture itself, comes in over the still.
 */
export function steppingIn(progress: number): { smooth: number; clip: number } {
  return { smooth: ease(progress / 0.6), clip: ease((progress - 0.4) / 0.6) };
}

/**
 * Stepping back, for progress 0 to 1, from a canvas `grown` to that size.
 * First the clip goes and the canvas returns to its own size, together. Only
 * then does the relief come back, and the ground with it: depth never shows
 * under a moving picture, and the ground, which is placed for a canvas of its
 * own size, never returns under a grown one.
 */
export function steppingBack(progress: number, grown: number): { clip: number; growth: number; smooth: number } {
  const first = ease(progress / 0.6);
  return {
    clip: 1 - first,
    growth: 1 + (grown - 1) * (1 - first),
    smooth: 1 - ease((progress - 0.6) / 0.4),
  };
}
