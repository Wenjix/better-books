import { MathUtils, Vector3 } from "three";
import { SEAT } from "../config.js";
import { DISTANCE } from "./sheet.js";

// Layout lengths use the rail's angular scale. The whole surface scales with depth.
export const CARD = { width: 0.55, height: 0.342, depth: 1.88 };
const halfW = CARD.width / 2, halfH = CARD.height / 2;
const turn = MathUtils.degToRad(12);
const halfX = halfW * Math.cos(turn), halfZ = halfW * Math.sin(turn);
const radius = (DISTANCE - halfZ) * Math.tan(MathUtils.degToRad(20)) - 0.005;
const floor = halfH - 0.085;
const maxX = Math.sqrt(radius ** 2 - (floor + halfH) ** 2) - halfX;
const gap = 0.078;
const eye = new Vector3(0, SEAT.eyeHeight, 0);

/** Find the nearest clear edge to the selected face, on the actual wrapped relief.
 * Every candidate leaves space for the lower rail and fits the full tilted rectangle. */
export function commentLayout(portrait: Vector3) {
  const ray = portrait.clone().sub(eye);
  const scale = DISTANCE / Math.max(0.05, -ray.z);
  const px = ray.x * scale, py = ray.y * scale;
  const side = px < 0 ? 1 : -1;
  const yaw = -side * turn;
  const candidates = [
    [px + side * (halfX + gap), py],
    [px, py + halfH + gap],
    [px, py - halfH - gap],
    [px - side * (halfX + gap), py],
  ];
  let bestScore = Infinity;
  let x = 0, y = floor;
  for (const [wantedX, wantedY] of candidates) {
    const cx = MathUtils.clamp(wantedX, -maxX, maxX);
    const top = Math.sqrt(radius ** 2 - (Math.abs(cx) + halfX) ** 2) - halfH;
    const cy = MathUtils.clamp(wantedY, floor, top);
    const dx = Math.abs(px - cx) - halfX, dy = Math.abs(py - cy) - halfH;
    const separation = Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy));
    // Prefer a clear portrait, then the shortest connection to its card.
    const score = separation >= gap - 0.005 ? separation : 10 + gap - separation;
    if (score < bestScore) {
      bestScore = score;
      x = cx;
      y = cy;
    }
  }
  const depth = Math.min(CARD.depth, Math.max(0.7, -ray.z * 0.94));
  const size = depth / DISTANCE;
  const position = new Vector3(x * size, SEAT.eyeHeight + y * size, -depth);
  // If a reader picked a central detail in the narrow band shared with the
  // card, move only the disc to the closest rim. The original paint stays linked.
  const dx = px - x, dy = py - y;
  let bx = px, by = py;
  if (Math.abs(dx) < halfX + gap && Math.abs(dy) < halfH + gap) {
    if (halfX - Math.abs(dx) < halfH - Math.abs(dy)) bx = x + (Math.sign(dx) || side) * (halfX + gap);
    else by = y + (Math.sign(dy) || 1) * (halfH + gap);
  }
  const badge = new Vector3(bx / scale, SEAT.eyeHeight + by / scale, portrait.z);
  const localX = MathUtils.clamp((bx - x) / Math.cos(yaw), -halfW, halfW);
  const edge = new Vector3(localX * Math.cos(yaw), MathUtils.clamp(by - y, -halfH, halfH), -localX * Math.sin(yaw))
    .multiplyScalar(size).add(position);
  return { position, yaw, size, badge, edge };
}
