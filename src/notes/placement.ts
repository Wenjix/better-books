import { Vector3 } from "three";

/**
 * Angles and sizes for things placed around the seated viewer.
 *
 * A direction is given in degrees from the seat's forward axis: `az` to the
 * right, `el` upwards. Points are relative to the eye, forward along -Z.
 */

export interface Direction {
  az: number;
  el: number;
}

const RAD = Math.PI / 180;

/** The width that spans `angleDeg` when seen from `distance` away. */
export function spanAt(distance: number, angleDeg: number): number {
  return 2 * distance * Math.tan((angleDeg * RAD) / 2);
}

export function directionOf(point: Vector3): Direction {
  return {
    az: Math.atan2(point.x, -point.z) / RAD,
    el: Math.atan2(point.y, Math.hypot(point.x, point.z)) / RAD,
  };
}

export function pointAt(direction: Direction, distance: number, out = new Vector3()): Vector3 {
  const az = direction.az * RAD;
  const el = direction.el * RAD;
  return out.set(
    distance * Math.cos(el) * Math.sin(az),
    distance * Math.sin(el),
    -distance * Math.cos(el) * Math.cos(az),
  );
}

/** How far a direction is from straight ahead, degrees. */
export function angleFromForward(direction: Direction): number {
  return Math.acos(Math.cos(direction.el * RAD) * Math.cos(direction.az * RAD)) / RAD;
}

/** Pull a direction in towards straight ahead until it is within `maxDeg`. */
export function within(direction: Direction, maxDeg: number): Direction {
  let d = direction;
  for (let i = 0; i < 6; i++) {
    const angle = angleFromForward(d);
    if (angle <= maxDeg) break;
    const scale = (maxDeg / angle) * 0.999;
    d = { az: d.az * scale, el: d.el * scale };
  }
  return d;
}

/**
 * Where to put a note panel for a hotspot.
 *
 * The panel's centre stays within `maxDeg` of straight ahead, so it is
 * readable in a narrow field of view, and the panel never covers its own
 * hotspot. Among the places that satisfy both, the nearest to the hotspot
 * wins, which keeps the leader line short.
 */
export function placePanel(
  hotspot: Direction,
  panel: { widthDeg: number; heightDeg: number },
  options: { maxDeg?: number; clearDeg?: number } = {},
): Direction {
  const maxDeg = options.maxDeg ?? 20;
  const clear = options.clearDeg ?? 3.5;
  const besideV = clear + panel.heightDeg / 2;
  const besideH = clear + panel.widthDeg / 2;
  const candidates = [
    { az: hotspot.az, el: hotspot.el - besideV },
    { az: hotspot.az, el: hotspot.el + besideV },
    { az: hotspot.az - besideH, el: hotspot.el },
    { az: hotspot.az + besideH, el: hotspot.el },
  ].map((c) => within(c, maxDeg));

  const margin = clear - 1;
  const covers = (c: Direction): boolean =>
    Math.abs(hotspot.az - c.az) < panel.widthDeg / 2 + margin &&
    Math.abs(hotspot.el - c.el) < panel.heightDeg / 2 + margin;
  const separation = (c: Direction): number => Math.hypot(c.az - hotspot.az, c.el - hotspot.el);

  const clearOnes = candidates.filter((c) => !covers(c));
  const pool = clearOnes.length > 0 ? clearOnes : candidates;
  return pool.reduce((best, c) => (separation(c) < separation(best) ? c : best));
}

/**
 * Where to centre a row of things to pick from, for a spot on the picture.
 * `halfSpanDeg` is from the row's centre to the centre of its end item.
 */
export function placeRow(
  spot: Direction,
  halfSpanDeg: number,
  options: { maxDeg?: number; dropDeg?: number } = {},
): Direction {
  const maxDeg = options.maxDeg ?? 20;
  const drop = options.dropDeg ?? 5;
  const cosMax = Math.cos(maxDeg * RAD);
  // The highest the row can sit and still have both ends inside the limit.
  const elMax = (Math.acos(Math.min(1, cosMax / Math.cos(halfSpanDeg * RAD))) / RAD) * 0.999;
  // Below the spot, so the hand does not cover it; above when the spot is already low.
  let el = spot.el - drop;
  if (el < -elMax) el = spot.el + drop;
  el = Math.min(elMax, Math.max(-elMax, el));
  // At that height, how far to either side the centre may go.
  const reach = Math.acos(Math.min(1, cosMax / Math.cos(el * RAD))) / RAD - halfSpanDeg;
  const azMax = Math.max(0, reach) * 0.999;
  return { az: Math.min(azMax, Math.max(-azMax, spot.az)), el };
}

/** Index of the direction nearest to `direction`, if it is within `maxDeg`. Otherwise -1. */
export function nearestWithin(direction: Direction, others: Direction[], maxDeg: number): number {
  let best = -1;
  let bestAngle = maxDeg;
  others.forEach((other, i) => {
    const angle = Math.hypot(other.az - direction.az, other.el - direction.el);
    if (angle <= bestAngle) {
      best = i;
      bestAngle = angle;
    }
  });
  return best;
}
