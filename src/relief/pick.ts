import { MathUtils, type Vector3 } from "three";
import { type ReliefParams, reliefDistance } from "./math.js";

/**
 * Which point of the picture a pointer's ray lands on.
 *
 * The ray is met with a simple stand-in for the canvas, not with the relief's
 * 58,000 vertices: a cylinder round the eye when the plate is open, a plane
 * when it is flat. The result is a place on the picture, (u, v). To show where
 * that is, ask the scene's anchor(u, v): it puts the cursor on the real
 * surface, along the eye's line through that point, so it sits on the
 * painting in stereo.
 *
 * `origin` and `direction` are relative to the eye, forward along -Z.
 * Returns image coordinates (u from the left, v from the top), or null when
 * the ray misses the picture or the plate is part-way open.
 */
export function pickCanvas(
  origin: Vector3,
  direction: Vector3,
  open: number,
  p: ReliefParams,
  cylinderRadius?: number,
): { u: number; v: number } | null {
  let u: number;
  let vUp: number;

  if (open >= 0.999) {
    // A cylinder at the middle of the relief's depth. For a ray from the eye
    // the radius makes no difference; for a ray from a hand it splits the error.
    const radius = cylinderRadius ?? reliefDistance(0.5, p.near, p.far);
    const a = direction.x * direction.x + direction.z * direction.z;
    if (a < 1e-9) return null;
    const b = 2 * (origin.x * direction.x + origin.z * direction.z);
    const c = origin.x * origin.x + origin.z * origin.z - radius * radius;
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return null;
    const t = (-b + Math.sqrt(discriminant)) / (2 * a);
    if (t <= 0) return null;
    const coverage = MathUtils.degToRad(p.coverageDeg);
    const azimuth = Math.atan2(origin.x + t * direction.x, -(origin.z + t * direction.z));
    const rise = (origin.y + t * direction.y) / radius;
    u = 0.5 + azimuth / coverage;
    vUp = 0.5 + (rise * p.widthM) / (coverage * p.heightM);
  } else if (open <= 0.001) {
    if (direction.z >= 0) return null;
    const t = (-p.D0 - origin.z) / direction.z;
    if (t <= 0) return null;
    u = 0.5 + (origin.x + t * direction.x) / p.widthM;
    vUp = 0.5 + (origin.y + t * direction.y) / p.heightM;
  } else {
    return null;
  }

  if (u < 0 || u > 1 || vUp < 0 || vUp > 1) return null;
  return { u, v: 1 - vUp };
}

/**
 * The same, refined for a ray that does not start at the eye (a hand, a
 * controller): the stand-in cylinder is resized to the surface's own distance
 * at the point found, and the ray is met again, a few times over. The answer
 * is then where the ray meets the painted surface, so the cursor sits on the
 * end of the ray the reader sees.
 *
 * `radiusAt(u, v)` is the surface's horizontal distance from the eye there.
 */
export function pickSurface(
  origin: Vector3,
  direction: Vector3,
  open: number,
  p: ReliefParams,
  radiusAt: (u: number, v: number) => number,
  passes = 4,
): { u: number; v: number } | null {
  let hit = pickCanvas(origin, direction, open, p);
  if (open < 0.999) return hit;
  // A ray from a hand can pass outside the middle-depth stand-in and still meet
  // nearer or farther paint by the picture's edge. Try those depths before giving up.
  hit ??= pickCanvas(origin, direction, open, p, reliefDistance(0, p.near, p.far));
  hit ??= pickCanvas(origin, direction, open, p, reliefDistance(1, p.near, p.far));
  for (let pass = 0; hit && pass < passes; pass++) {
    const finer = pickCanvas(origin, direction, open, p, radiusAt(hit.u, hit.v));
    // The stand-in answered, but at the surface's own distance there the ray
    // meets nothing: the answer so far is a place the ray never reached.
    if (!finer) return null;
    hit = finer;
  }
  return hit;
}
