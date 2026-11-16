/**
 * The mixing rules, as plain arithmetic. The mixer (mixer.ts) turns these
 * numbers into Web Audio gains.
 */

export interface BusGains {
  narration: number;
  ambient: number;
  interface: number;
}

/**
 * Bus levels for the current moment.
 *   - The ambient bed opens with the plate: its level follows `open`.
 *   - While the narration is speaking, the bed ducks to half.
 *   - Narration and interface sounds play at their set gains.
 */
export function busGains(input: { open: number; narrating: boolean; gains: BusGains }): BusGains {
  const open = Math.min(1, Math.max(0, input.open));
  return {
    narration: input.gains.narration,
    ambient: input.gains.ambient * open * (input.narrating ? 0.5 : 1),
    interface: input.gains.interface,
  };
}

/** Seconds until the next distant gun. `random` returns 0..1. */
export function nextGunDelay(random: () => number, min: number, max: number): number {
  return min + (max - min) * random();
}

/**
 * How long the voice takes to come back in, seconds.
 *
 * After a note it returns gently. After the first page (the reader pressed
 * Continue) it should sound like a simple unpause: a fade long enough to
 * swallow part of a word would make the pick-up miss the very word it is
 * meant to carry on from. A few hundredths of a second only stops a click.
 */
export function narrationFadeSeconds(after: "note" | "landing"): number {
  return after === "landing" ? 0.06 : 0.5;
}

/**
 * The sound to play as the open plate folds away, if any.
 *
 * Closing back to the book plays the settling swell. Following the ribbon to
 * another painting plays nothing: that swell is as long as a close and
 * settles into a quiet room, while the fold before a link is shorter and is
 * followed by another open field, whose own opening swell comes soon after.
 */
export function leavingSound(then: "plate" | "page" | "bare"): "close" | null {
  return then === "plate" ? null : "close";
}
