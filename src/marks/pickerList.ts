import { type Direction, angleFromForward } from "../notes/placement.js";

/**
 * Where the list of six marks opens.
 *
 * Every row carries its glyph and its words, so the list is large: about
 * eighteen degrees each way. All of it must be read and pinched, so all of it
 * stays within twenty degrees of straight ahead, and it opens beside the spot
 * the reader pointed at instead of over it.
 */

export interface ListSize {
  widthDeg: number;
  heightDeg: number;
}

const RAD = Math.PI / 180;

/** How far the list's farthest corner is from straight ahead, degrees. */
export function farthestCorner(centre: Direction, size: ListSize): number {
  return angleFromForward({ az: Math.abs(centre.az) + size.widthDeg / 2, el: Math.abs(centre.el) + size.heightDeg / 2 });
}

/** The most one coordinate of the centre may be, given the other, for every corner to stay inside `maxDeg`. */
function room(other: number, halfOther: number, half: number, maxDeg: number): number {
  const cosine = Math.cos(maxDeg * RAD) / Math.cos((Math.abs(other) + halfOther) * RAD);
  if (cosine > 1) return -1; // No room at all with the other coordinate where it is.
  return Math.acos(cosine) / RAD - half;
}

const towards = (value: number, limit: number): number => Math.sign(value) * Math.min(Math.abs(value), Math.max(0, limit) * 0.999);

/** Slide a centre in until every corner is within `maxDeg`: up or down first, then sideways, or the other way round. */
function fit(wanted: Direction, size: ListSize, maxDeg: number, elevationFirst: boolean): Direction {
  let { az, el } = wanted;
  const slideEl = (): void => {
    el = towards(el, room(az, size.widthDeg / 2, size.heightDeg / 2, maxDeg));
  };
  const slideAz = (): void => {
    az = towards(az, room(el, size.heightDeg / 2, size.widthDeg / 2, maxDeg));
  };
  if (farthestCorner({ az, el }, size) <= maxDeg) return { az, el };
  if (elevationFirst) {
    slideEl();
    slideAz();
  } else {
    slideAz();
    slideEl();
  }
  return { az, el };
}

/**
 * The centre of a list for a spot on the picture. The list goes beside the
 * spot, clear of it by `clearDeg` where there is room, and is then slid in
 * until every corner is within `maxDeg` of straight ahead. Of the places that
 * leave the spot uncovered, the nearest to it wins. Near the middle of the
 * view that is a place level with the spot and hard up against it; the ring
 * that marks the spot is drawn over the list, so it is never hidden.
 */
export function placeList(
  spot: Direction,
  size: ListSize,
  options: { maxDeg?: number; clearDeg?: number; keepDeg?: number } = {},
): Direction {
  const maxDeg = options.maxDeg ?? 20;
  const clear = options.clearDeg ?? 3;
  // How far the list must stand off the spot to count as clear of it. None, by default: the ring that
  // marks the spot is drawn over the list, and a list level with the spot stays inside a desktop window,
  // where one stacked above it would run off the top.
  const keep = options.keepDeg ?? 0;
  // A list that cannot fit anywhere is centred: the best that can be done.
  if (farthestCorner({ az: 0, el: 0 }, size) > maxDeg) return { az: 0, el: 0 };

  const besideH = clear + size.widthDeg / 2;
  const besideV = clear + size.heightDeg / 2;
  const wanted: Direction[] = [
    { az: spot.az - besideH, el: spot.el },
    { az: spot.az + besideH, el: spot.el },
    { az: spot.az, el: spot.el - besideV },
    { az: spot.az, el: spot.el + besideV },
  ];
  const candidates = wanted.flatMap((c) => [fit(c, size, maxDeg, true), fit(c, size, maxDeg, false)]);

  const covers = (c: Direction): boolean =>
    Math.abs(spot.az - c.az) < size.widthDeg / 2 + keep && Math.abs(spot.el - c.el) < size.heightDeg / 2 + keep;
  const separation = (c: Direction): number => Math.hypot(c.az - spot.az, c.el - spot.el);

  const clearOnes = candidates.filter((c) => !covers(c));
  if (clearOnes.length > 0) return clearOnes.reduce((best, c) => (separation(c) < separation(best) ? c : best));
  // Every place covers the spot: take the one that leaves it nearest an edge.
  return candidates.reduce((best, c) => (separation(c) > separation(best) ? c : best));
}

/** How far each row's middle is above the middle of the list, degrees: the first row is the top one. */
export function rowOffsets(count: number, pitchDeg: number): number[] {
  return Array.from({ length: count }, (_, i) => ((count - 1) / 2 - i) * pitchDeg);
}
