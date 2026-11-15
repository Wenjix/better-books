import { Vector3 } from "three";
import { SEAT } from "../config.js";
import { angleFromForward, directionOf } from "../notes/placement.js";

/**
 * In development, say so when anything the reader must read or pinch is
 * centred more than 20 degrees from straight ahead: the headset's sharp,
 * comfortable field is narrow.
 */
const LIMIT_DEG = 20;
const eye = new Vector3(0, SEAT.eyeHeight, 0);
const scratch = new Vector3();
const warned = new Set<string>();

/** How far a point is from straight ahead of the seat, degrees. */
export function panelAngle(centre: Vector3): number {
  return angleFromForward(directionOf(scratch.copy(centre).sub(eye)));
}

export function checkPanel(name: string, centre: Vector3): void {
  if (!import.meta.env?.DEV) return;
  const angle = panelAngle(centre);
  if (angle <= LIMIT_DEG + 0.05) return;
  const key = `${name}:${Math.round(angle)}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[layout] The ${name} is centred ${angle.toFixed(1)} degrees from straight ahead; the limit is ${LIMIT_DEG}.`);
}
