import { Sheet, surfaceCanvas } from "./sheet.js";

// Each disc has a four-degree selection area. Only the smaller inked centre
// covers the painting. The study's Android panels use the same glyph atlas.
export const toolSize = 0.106;
export const toolPitch = 0.134;
export const toolY = -0.37;
export const friendsY = -0.272;
export const placesY = -0.124;
const icons = ["tools", "friends", "add", "menu", "close", "back", "persona", "like", "reply"] as const;
export type ToolIcon = (typeof icons)[number] | "play";
const fallbacks = ["•••", "Friends", "+", "☰", "×", "←", "↩", "♡", "↶"];

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGlyph(ctx: CanvasRenderingContext2D, atlas: HTMLImageElement, glyph: ToolIcon, x: number, y: number, size: number): void {
  if (glyph === "play") {
    ctx.fillStyle = "#25362f";
    ctx.beginPath();
    ctx.moveTo(x - size * 0.23, y - size * 0.32);
    ctx.lineTo(x + size * 0.34, y);
    ctx.lineTo(x - size * 0.23, y + size * 0.32);
    ctx.closePath();
    ctx.fill();
    return;
  }
  const index = icons.indexOf(glyph), tile = atlas.naturalHeight;
  if (tile) {
    ctx.drawImage(atlas, index * tile, 0, tile, tile, x - size / 2, y - size / 2, size, size);
    return;
  }
  ctx.fillStyle = "#25362f";
  ctx.font = "600 " + size + "px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(fallbacks[index], x, y, size);
}

export function paintingTool(
  sheet: Sheet, glyph: ToolIcon, label: string, run: (() => void) | undefined, x: number, y: number,
  legend: { text?: string; below?: boolean; faceLabel?: string; captionAtRest?: boolean } = {},
): void {
  const quiet = glyph === "tools";
  const targetSize = quiet ? 0.12 : toolSize;
  const canvas = surfaceCanvas(targetSize, targetSize);
  const ctx = canvas.getContext("2d")!;
  const size = canvas.width, middle = size / 2;
  const inkSize = size * (toolSize / targetSize);
  const help = legend.text ?? label;
  const caption = help === legend.faceLabel ? null : sheet.legend(help, x, y + (legend.below ? -0.092 : 0.084));
  const paint = (hot: boolean) => {
    ctx.clearRect(0, 0, size, size);
    const radius = legend.faceLabel ? inkSize * (hot ? 0.30 : 0.27) : inkSize * (quiet && !hot ? 0.224 : hot ? 0.38 : 0.32);
    const cy = legend.faceLabel ? size * 0.35 : middle;
    circle(ctx, middle, cy + 2, radius + 2, "rgba(27,29,23,0.47)");
    circle(ctx, middle, cy, radius, !run ? "#aaa695" : hot ? "#ffe2a0" : quiet ? "#e4ddc9" : "#f0e9d8");
    drawGlyph(ctx, sheet.glyphs, glyph, middle, cy, radius * 1.47);
    if (legend.faceLabel) {
      ctx.font = "600 " + size * 0.22 + "px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const width = Math.min(size - 4, ctx.measureText(legend.faceLabel).width + 16);
      ctx.beginPath();
      ctx.roundRect(middle - width / 2, size * 0.68, width, size * 0.29, size * 0.12);
      ctx.fillStyle = "#213029";
      ctx.fill();
      ctx.fillStyle = hot ? "#ffe2a0" : "#fff6e4";
      ctx.fillText(legend.faceLabel, middle, size * 0.825, width - 10);
    }
    if (caption) caption.visible = hot || !run || legend.captionAtRest === true;
  };
  paint(false);
  sheet.mount({ label, run }, canvas, x, y, targetSize, targetSize, paint, sheet.root, !legend.faceLabel);
}
