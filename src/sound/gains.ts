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
