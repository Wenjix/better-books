import { Vector3, type Group } from "three";
import { SEAT } from "../config.js";
import { profiles, type Actor } from "../social/fixtures.js";
import { CARD } from "./commentLayout.js";
import { action, DISTANCE, rows, Sheet, surfaceCanvas } from "./sheet.js";

export const portraitSize = 0.113;
const friendWidth = 0.167, friendHeight = 0.118, friendGap = 0.028;
const railHalfWidth = (4 * friendWidth + 3 * friendGap) / 2;

/** A face that would land behind the friends rail rests just above it.
 * Put this displaced face at overlay depth so a low hand can also point at it. */
export function clearFriendsRail(at: Vector3): void {
  const scale = DISTANCE / -at.z;
  const x = at.x * scale, y = (at.y - SEAT.eyeHeight) * scale;
  const clearance = portraitSize / 2 + 0.02;
  if (Math.abs(x) > railHalfWidth + clearance || Math.abs(y - rows[2]) > friendHeight / 2 + clearance) return;
  const depth = Math.min(-at.z, CARD.depth);
  const upperEdge = rows[2] + friendHeight / 2 + clearance + 0.055;
  at.set(x * depth / DISTANCE, SEAT.eyeHeight + upperEdge * depth / DISTANCE, -depth);
}

/** The disc on the paint is the target. Its image, rim and hit geometry share a centre. */
export function paintingPortrait(sheet: Sheet, parent: Group, actor: Actor, selected: boolean, select: () => void) {
  const profile = profiles[actor];
  const canvas = surfaceCanvas(portraitSize, portraitSize);
  const ctx = canvas.getContext("2d")!;
  const size = canvas.width;
  const paint = (hot: boolean) => {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = hot || selected ? "#eed097" : "#c6bc9f";
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "#24352f";
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - (selected ? 7 : 3), 0, 2 * Math.PI);
    ctx.fill();
    const rim = selected || hot ? 12 : 6;
    sheet.drawFace(ctx, profile.portrait, rim, rim, size - 2 * rim);
  };
  paint(false);
  return sheet.mount(action(profile.name, select), canvas, 0, 0, portraitSize, portraitSize, paint, parent, true);
}

export function friendButton(sheet: Sheet, actor: Actor, index: number, count: number, selected: boolean, select: () => void): void {
  const profile = profiles[actor];
  const width = friendWidth, height = friendHeight;
  const canvas = surfaceCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  const paint = (hot: boolean) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = selected ? "#39564c" : "#22342f";
    ctx.strokeStyle = hot || selected ? "#ecd196" : "#829286";
    ctx.lineWidth = selected ? 5 : 3;
    ctx.beginPath();
    ctx.roundRect(3, 3, w - 6, h - 6, 23);
    ctx.fill();
    ctx.stroke();
    sheet.drawFace(ctx, profile.portrait, w / 2 - 35, 9, 70);
    ctx.fillStyle = "#fff4dc";
    ctx.font = "500 43px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(profile.name.split(" ")[0] + " " + count, w / 2, h - 33);
    if (selected) {
      ctx.lineWidth = 5;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(w - 40, 29);
      ctx.lineTo(w - 32, 37);
      ctx.lineTo(w - 18, 20);
      ctx.stroke();
    }
  };
  paint(false);
  sheet.mount(action(profile.name, select), canvas, (index - 1.5) * (width + friendGap), rows[2], width, height, paint);
}
