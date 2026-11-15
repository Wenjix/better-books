/**
 * Has the reader moved off the seat, and is now a moment when the world may
 * be put back under them?
 *
 * The world is built round one seat. A reader who shuffles their chair a
 * little is left alone. One who has ended up more than half a metre away is
 * re-anchored, but only where the move cannot be seen: in the dark between
 * plates, or as they come back from an absence at the book. Never while a
 * plate is up or open: the painting must not jump under the eye.
 */

type Point = { x: number; y: number; z: number };

/** How far the head is from the seat across the floor, metres. Sitting taller or lower does not count. */
export function horizontalDrift(head: Point, seat: Point): number {
  return Math.hypot(head.x - seat.x, head.z - seat.z);
}

export function shouldReanchor(now: { drift: number; state: string; returning: boolean }, limit = 0.5): boolean {
  if (!(now.drift > limit)) return false;
  if (now.state === "between") return true;
  return now.returning && (now.state === "book" || now.state === "page");
}
