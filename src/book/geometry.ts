import { MathUtils, Quaternion, Vector3 } from "three";
import { BOOK, PAGE, SEAT, TURN } from "../config.js";

/**
 * Where the book and its pages are. Pure maths, shared by the scene builder
 * and by the tests that hold the layout to the legibility rule.
 *
 * Book space: the origin is the middle of the spine. +X runs to the right-hand
 * page, +Y up the spine, +Z towards the reader. The book is tipped back so
 * that +Z points at the seated eye. Each page is raised from flat by
 * BOOK.openingDeg, like a book resting open on a stand.
 */

export interface PageMetrics {
  /** Everything in metres. */
  em: number;
  width: number;
  height: number;
  measure: number;
  marginInner: number;
  marginOuter: number;
  marginTop: number;
  marginBottom: number;
  leading: number;
}

export function pageMetrics(): PageMetrics {
  const em = PAGE.emMetres;
  const lines = 1 + PAGE.headGapLines + PAGE.textLines + PAGE.footGapLines + 1;
  return {
    em,
    measure: PAGE.measureEm * em,
    marginInner: PAGE.marginInnerEm * em,
    marginOuter: PAGE.marginOuterEm * em,
    marginTop: PAGE.marginTopEm * em,
    marginBottom: PAGE.marginBottomEm * em,
    leading: PAGE.leadingEm * em,
    width: (PAGE.marginInnerEm + PAGE.measureEm + PAGE.marginOuterEm) * em,
    height: (PAGE.marginTopEm + lines * PAGE.leadingEm + PAGE.marginBottomEm) * em,
  };
}

const opening = (): number => MathUtils.degToRad(BOOK.openingDeg);

/** A point on a resting page, in book space. `u` is metres from the spine, `y` metres above the page's middle. */
export function pagePoint(side: "left" | "right", u: number, y: number): Vector3 {
  const x = u * Math.cos(opening());
  return new Vector3(side === "left" ? -x : x, y, u * Math.sin(opening()));
}

/** World position of the middle of the spine. */
export function bookPosition(): Vector3 {
  const pitch = MathUtils.degToRad(BOOK.pitchDownDeg);
  return new Vector3(
    0,
    SEAT.eyeHeight - BOOK.distance * Math.sin(pitch),
    -BOOK.distance * Math.cos(pitch),
  );
}

/** World orientation of the book: tipped back so the pages face the eye. */
export function bookQuaternion(): Quaternion {
  return new Quaternion().setFromAxisAngle(
    new Vector3(1, 0, 0),
    -MathUtils.degToRad(BOOK.pitchDownDeg),
  );
}

/** Book space to world space. */
export function toWorld(local: Vector3): Vector3 {
  return local.clone().applyQuaternion(bookQuaternion()).add(bookPosition());
}

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * Direction of the turning leaf at a point along it, as an angle in the XZ
 * plane: `opening` when it lies on the right page, pi minus that on the left.
 * The free edge runs ahead of the spine side, which is what curls the page.
 */
function leafAngle(progress: number, along: number): number {
  const rest = opening();
  const lead = TURN.edgeLead;
  const edge = smooth(progress / lead);
  const spine = smooth((progress - (1 - lead)) / lead);
  const blend = Math.pow(along, TURN.curlPower);
  return rest + (Math.PI - 2 * rest) * (spine + (edge - spine) * blend);
}

/**
 * The leaf's cross-section: `columns + 1` points from the spine to the free
 * edge, as [x0, z0, x1, z1, ...] in book space. The leaf never stretches.
 */
export function leafColumns(progress: number, columns: number, width = pageMetrics().width): Float32Array {
  const out = new Float32Array((columns + 1) * 2);
  const subSteps = 4;
  const ds = width / (columns * subSteps);
  let x = 0;
  let z = 0;
  for (let c = 1; c <= columns; c++) {
    for (let s = 0; s < subSteps; s++) {
      const along = ((c - 1) * subSteps + s + 0.5) / (columns * subSteps);
      const angle = leafAngle(progress, along);
      x += Math.cos(angle) * ds;
      z += Math.sin(angle) * ds;
    }
    out[c * 2] = x;
    out[c * 2 + 1] = z;
  }
  return out;
}

/** One point of the leaf's cross-section, `u` metres from the spine. */
export function leafProfile(progress: number, u: number): { x: number; z: number } {
  const width = pageMetrics().width;
  const steps = 64;
  const ds = u / steps;
  let x = 0;
  let z = 0;
  for (let s = 0; s < steps; s++) {
    const angle = leafAngle(progress, ((s + 0.5) * ds) / width);
    x += Math.cos(angle) * ds;
    z += Math.sin(angle) * ds;
  }
  return { x, z };
}
