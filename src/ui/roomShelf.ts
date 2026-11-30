import { fontSpec } from "../book/fonts.js";
import type { ReadingRoom } from "../rooms/readingRoom.js";
import { action, Sheet, surfaceCanvas } from "./sheet.js";

/** Bound cloth, brass and book type carry the reading controls into the scene. */
export function readingTab(
  sheet: Sheet, kind: "room" | "painting", run: () => void, earned = false,
): void {
  const room = kind === "room";
  const label = room ? "Reading rooms" : "Open painting";
  const width = 0.31, height = 0.10;
  const canvas = surfaceCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  const paint = (hot: boolean) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = hot ? "#efe1c4" : "#20332f";
    ctx.strokeStyle = hot || earned ? "#ecc887" : "#a5a08b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(3, 3, w - 6, h - 6, 15);
    ctx.fill();
    ctx.stroke();
    const brass = hot ? "#58472c" : "#e8cb90";
    ctx.strokeStyle = brass;
    ctx.lineWidth = 4;
    ctx.lineCap = ctx.lineJoin = "round";
    const y = h / 2;
    ctx.beginPath();
    if (room) {
      ctx.moveTo(24, y + 20);
      ctx.lineTo(24, y - 4);
      ctx.arc(44, y - 4, 20, Math.PI, 2 * Math.PI);
      ctx.lineTo(64, y + 20);
      ctx.closePath();
      ctx.moveTo(44, y - 24); ctx.lineTo(44, y + 20);
      ctx.moveTo(24, y - 4); ctx.lineTo(64, y - 4);
    } else {
      ctx.rect(21, y - 20, 46, 38);
      ctx.moveTo(23, y + 10); ctx.lineTo(37, y - 4); ctx.lineTo(47, y + 5); ctx.lineTo(55, y - 3); ctx.lineTo(65, y + 8);
    }
    ctx.stroke();
    ctx.textBaseline = "middle";
    ctx.fillStyle = hot ? "#1c3029" : "#fff4dd";
    ctx.font = fontSpec(41);
    ctx.fillText(label, 84, earned ? y - 13 : y, w - 102);
    if (earned) {
      ctx.fillStyle = brass;
      ctx.font = "500 27px system-ui";
      ctx.fillText("Ballroom unlocked", 84, y + 23, w - 102);
    }
  };
  paint(false);
  sheet.mount(action(label, run), canvas, room ? -0.18 : 0.18, -0.11, width, height, paint);
}

/** Only the lower, separately mounted actions receive a pinch. The two
 * catalogue studies are printed illustrations on the same sheet as the room. */
export function roomShelf(sheet: Sheet, room: ReadingRoom, studies: HTMLImageElement): void {
  const width = 0.76, height = 0.42;
  const canvas = surfaceCanvas(width, height);
  const c = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height, inset = 30;
  c.fillStyle = "#192b27";
  c.strokeStyle = "#b39b6d";
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(2, 2, w - 4, h - 4, 19);
  c.fill(); c.stroke();
  c.fillStyle = "#fff1d9"; c.font = fontSpec(52);
  c.fillText("Reading rooms", inset, 65);

  // Use the central, rectilinear band of the sphere for the book illustration.
  c.fillStyle = "#34443c";
  const imageW = 393, imageH = 174;
  c.fillRect(inset, 91, imageW, imageH);
  if (room.status === "ready") {
    const pic = room.image;
    c.drawImage(pic, pic.width * 0.26, pic.height * 0.31, pic.width * 0.46, pic.height * 0.36, inset, 91, imageW, imageH);
  }
  const textX = 449;
  c.fillStyle = "#fff1d9"; c.font = fontSpec(45);
  c.fillText("English Quay ballroom", textX, 139, w - textX - inset);
  const owned = room.library.state !== "locked";
  c.font = "500 29px system-ui"; c.fillStyle = "#e6c78c";
  const active = room.library.state === "in-use" && room.status === "ready";
  c.fillText(active ? "In use" : owned ? "In your collection" : "War and Peace", textX, 184);
  c.font = "400 27px system-ui"; c.fillStyle = "#e1ddcf";
  const detail = owned
    ? room.library.durable ? ["Yours for any book", "on this device."] : ["Kept for this visit."]
    : ["Read the first ball and", "turn the page to unlock."];
  if (room.status === "unavailable") detail.splice(0, detail.length, "The room image", "couldn’t load.");
  detail.forEach((line, i) => c.fillText(line, textX, 222 + i * 32));

  c.strokeStyle = "#697267"; c.lineWidth = 1;
  c.beginPath(); c.moveTo(inset, 295); c.lineTo(w - inset, 295); c.stroke();
  c.fillStyle = "#e3c790"; c.font = "500 27px system-ui";
  c.fillText("Room studies · preview only", inset, 337);
  ["Country library", "Campaign tent"].forEach((name, i) => {
    const x = inset + i * 425, y = 358, thumb = 106;
    c.fillStyle = "#34443c"; c.fillRect(x, y, thumb, thumb);
    if (studies.naturalWidth) {
      const half = studies.naturalWidth / 2;
      c.drawImage(studies, i * half, 0, half, studies.naturalHeight, x, y, thumb, thumb);
    }
    c.font = fontSpec(35); c.fillStyle = "#f3ead7";
    c.fillText(name, x + thumb + 16, y + 62);
  });
  sheet.mount({ label: "Reading room collection" }, canvas, 0, 0.075, width, height);
}
