import { Vector3, type Group } from "three";
import { SEAT } from "../config.js";
import { profiles, type Actor } from "../social/fixtures.js";
import { CARD } from "./commentLayout.js";
import { action, DISTANCE, Sheet, surfaceCanvas } from "./sheet.js";
import { circle, friendsY, placesY, toolPitch, toolSize } from "./paintingTools.js";

export const portraitSize = 0.113;
/** Raise the ends of the longer rail so the same pitch and full targets
 * fit the 20° seated cone with a degree of air between adjacent discs. */
export const friendsEdgeY = friendsY + 0.065;
export function friendsRailX(slot: number, hasFilm: boolean): number {
  return (slot - (hasFilm ? 3 : 2.5)) * toolPitch;
}

/** A face that would land behind the friends rail rests just above it.
 * Put this displaced face at overlay depth so a low hand can also point at it. */
export function clearFriendsRail(at: Vector3, places: boolean, hasFilm: boolean): void {
  const scale = DISTANCE / -at.z;
  const x = at.x * scale, y = (at.y - SEAT.eyeHeight) * scale;
  const clearance = portraitSize / 2 + 0.02;
  const railTop = hasFilm && Math.abs(x) > 2 * toolPitch ? friendsEdgeY : friendsY;
  const top = (places ? placesY : railTop) + toolSize / 2;
  const bottom = friendsY - toolSize / 2 - clearance;
  // A low hand aiming at distant paint crosses the rail in a different place
  // from the eye ray. Bring that face forward along its sightline first.
  const depthToRail = Math.max(0, 1 - (DISTANCE - 0.12) / Math.max(0.01, -at.z - 0.12));
  const halfWidth = Math.abs(friendsRailX(0, hasFilm)) + toolSize / 2 + clearance;
  if (Math.abs(x) > halfWidth + 0.30 * depthToRail ||
      y > top + clearance + 0.38 * depthToRail || y < bottom) return;
  const depth = Math.min(-at.z, CARD.depth);
  const upperEdge = top + clearance + 0.055;
  const lifted = Math.abs(x) <= halfWidth && y <= top + clearance ? upperEdge : y;
  at.set(x * depth / DISTANCE, SEAT.eyeHeight + lifted * depth / DISTANCE, -depth);
}

/** The disc on the paint is the target. Its image, rim and hit geometry share a centre. */
export function paintingPortrait(sheet: Sheet, parent: Group, actor: Actor, selected: boolean, select: () => void) {
  const profile = profiles[actor];
  const canvas = surfaceCanvas(portraitSize, portraitSize);
  const ctx = canvas.getContext("2d")!;
  const size = canvas.width;
  const paint = (hot: boolean) => {
    ctx.clearRect(0, 0, size, size);
    const radius = size * (hot || selected ? 0.38 : 0.29);
    const rim = hot || selected ? 4 : 2.5;
    circle(ctx, size / 2, size / 2 + 1, radius + 2, "#31392edf");
    circle(ctx, size / 2, size / 2, radius, hot || selected ? "#f3d58f" : "#f0e6cb");
    const inset = size / 2 - radius + rim;
    sheet.drawFace(ctx, profile.portrait, inset, inset, size - 2 * inset);
  };
  paint(false);
  return sheet.mount(action(profile.name, select), canvas, 0, 0, portraitSize, portraitSize, paint, parent, true);
}

export function friendButton(sheet: Sheet, actor: Actor, x: number, count: number, selected: boolean, select: () => void): void {
  const profile = profiles[actor];
  const canvas = surfaceCanvas(toolSize, toolSize);
  const ctx = canvas.getContext("2d")!;
  const mid = canvas.width / 2;
  const name = profile.name.split(" ")[0];
  const legend = sheet.legend(name + " · " + count + (count === 1 ? " comment" : " comments"), x, friendsY - 0.092);
  const paint = (hot: boolean) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const radius = canvas.width * (hot ? 0.41 : 0.37);
    circle(ctx, mid, mid + 2, radius + 2, "rgba(26,34,29,.65)");
    circle(ctx, mid, mid, radius, selected || hot ? "#ffe0a0" : "#f2e6cf");
    const inset = mid - radius + (selected ? 5 : 3);
    sheet.drawFace(ctx, profile.portrait, inset, inset, 2 * (mid - inset));
    if (selected) {
      circle(ctx, mid + radius * .72, mid + radius * .64, 12, "#ffe1a1");
      ctx.strokeStyle = "#26382e";
      ctx.lineWidth = 3;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.beginPath();
      const cx = mid + radius * .72, cy = mid + radius * .64;
      ctx.moveTo(cx - 5, cy);
      ctx.lineTo(cx - 1, cy + 4);
      ctx.lineTo(cx + 6, cy - 5);
      ctx.stroke();
    }
    legend.visible = hot;
  };
  paint(false);
  sheet.mount(action(profile.name, select), canvas, x, friendsY, toolSize, toolSize, paint, sheet.root, true);
}
