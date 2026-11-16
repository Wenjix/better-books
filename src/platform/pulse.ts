/**
 * The two slow movements that say "this can be pinched".
 *
 * Both are slow on purpose: quick blinking in a headset is tiring, and at the
 * edge of the view it reads as a fault.
 */

/** A swell from 0 to 1 and back, once every `period` seconds. */
export function slowPulse(time: number, period = 2.8): number {
  return 0.5 - 0.5 * Math.cos((time / period) * Math.PI * 2);
}

/** A ring that spreads from its own size and fades to nothing, once every `period` seconds. */
export function ping(time: number, period = 2.6): { scale: number; opacity: number } {
  const phase = (((time / period) % 1) + 1) % 1;
  return { scale: 1 + phase, opacity: (1 - phase) * (1 - phase) };
}
