import { CanvasTexture, SRGBColorSpace } from "three";
import { fontSpec } from "../book/fonts.js";

/**
 * The drawings: six mark glyphs, twelve bookplate emblems, six colours.
 * All are original, simple line shapes drawn in code. Each mark kind has its
 * own shape, so a mark can be told apart without relying on colour.
 */

/** The six colours as they glow on the painting, and the same six as inks on the page. */
export const COLOURS = ["#e0634a", "#e2ad3f", "#7fb486", "#62a7cb", "#b489c8", "#f0e6cc"] as const;
export const INKS = ["#a8321c", "#96690c", "#3d6c45", "#2a607f", "#6b4384", "#4a4034"] as const;

/**
 * How a mark is drawn on its texture, in pixels: the glyph, `glyphPx` across,
 * centred on (glyphX, glyphY), and the reader's emblem at its lower right.
 */
export const MARK_ART = { width: 176, height: 112, glyphX: 56, glyphY: 56, glyphPx: 88, emblemX: 130, emblemY: 80, emblemR: 21 } as const;

type Ctx = CanvasRenderingContext2D;

function polygon(ctx: Ctx, cx: number, cy: number, r: number, sides: number, turn = -Math.PI / 2, inner = 1): void {
  ctx.beginPath();
  const points = inner === 1 ? sides : sides * 2;
  for (let i = 0; i < points; i++) {
    const radius = inner !== 1 && i % 2 === 1 ? r * inner : r;
    const a = turn + (i / points) * Math.PI * 2;
    ctx[i === 0 ? "moveTo" : "lineTo"](cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
  }
  ctx.closePath();
}

function stroke(ctx: Ctx, colour: string, width: number): void {
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

/** One of the six mark glyphs, centred on (cx, cy) inside radius r. */
export function drawKind(ctx: Ctx, kind: number, cx: number, cy: number, r: number, colour: string): void {
  stroke(ctx, colour, r * 0.2);
  const line = (x0: number, y0: number, x1: number, y1: number): void => {
    ctx.beginPath();
    ctx.moveTo(cx + x0 * r, cy + y0 * r);
    ctx.lineTo(cx + x1 * r, cy + y1 * r);
    ctx.stroke();
  };
  if (kind === 0) {
    // Look here: a ring with a dot.
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 1) {
    // This stayed with me: a solid lozenge.
    polygon(ctx, cx, cy, r * 0.92, 4);
    ctx.fill();
  } else if (kind === 2) {
    // I didn't expect this: a burst of eight rays.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line(Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.cos(a) * 0.92, Math.sin(a) * 0.92);
    }
  } else if (kind === 3) {
    // Beautiful: four petals.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 0.46, cy + Math.sin(a) * r * 0.46, r * 0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (kind === 4) {
    // Terrible: a heavy saltire.
    ctx.lineWidth = r * 0.3;
    line(-0.7, -0.7, 0.7, 0.7);
    line(-0.7, 0.7, 0.7, -0.7);
  } else {
    // I don't understand this: a spiral that does not close.
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * Math.PI * 3.5;
      const radius = r * (0.12 + 0.76 * (i / 60));
      ctx[i === 0 ? "moveTo" : "lineTo"](cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    }
    ctx.stroke();
  }
}

/** One of the twelve bookplate emblems, centred on (cx, cy) inside radius r. */
export function drawEmblem(ctx: Ctx, emblem: number, cx: number, cy: number, r: number, colour: string): void {
  stroke(ctx, colour, r * 0.17);
  const path = (points: [number, number][], close = false): void => {
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i === 0 ? "moveTo" : "lineTo"](cx + x * r, cy + y * r));
    if (close) ctx.closePath();
    ctx.stroke();
  };
  switch (emblem % 12) {
    case 0: // crescent
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.85, Math.PI * 0.3, Math.PI * 1.7);
      ctx.arc(cx + r * 0.38, cy, r * 0.62, Math.PI * 1.62, Math.PI * 0.38, true);
      ctx.closePath();
      ctx.stroke();
      break;
    case 1: polygon(ctx, cx, cy + r * 0.12, r * 0.9, 3); ctx.stroke(); break;
    case 2: polygon(ctx, cx, cy, r * 0.9, 4, Math.PI / 4); ctx.stroke(); break;
    case 3: polygon(ctx, cx, cy, r * 0.88, 5); ctx.stroke(); break;
    case 4: polygon(ctx, cx, cy, r * 0.88, 6, 0); ctx.stroke(); break;
    case 5: polygon(ctx, cx, cy, r * 0.92, 5, -Math.PI / 2, 0.42); ctx.stroke(); break;
    case 6: path([[0, -0.85], [0, 0.85]]); path([[-0.85, 0], [0.85, 0]]); break;
    case 7: for (const y of [-0.55, 0, 0.55]) path([[-0.75, y], [0.75, y]]); break;
    case 8: path([[-0.7, 0.05], [0, -0.6], [0.7, 0.05]]); path([[-0.7, 0.65], [0, 0], [0.7, 0.65]]); break;
    case 9:
      for (const radius of [0.85, 0.42]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case 10: path([[-0.65, -0.8], [0.65, -0.8], [-0.65, 0.8], [0.65, 0.8]], true); break;
    default: path([[0, 0.85], [0, -0.8]]); path([[-0.55, -0.25], [0, -0.82], [0.55, -0.25]]); break;
  }
}

function canvasTexture(width: number, height: number, draw: (ctx: Ctx) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const made = new CanvasTexture(canvas);
  made.colorSpace = SRGBColorSpace;
  return made;
}

const cache = new Map<string, CanvasTexture>();
const plaques = new Map<string, { texture: CanvasTexture; aspect: number }>();

/** The few textures every plate shares (the six glyphs, the cursor, the short lines of text), made once. */
function texture(key: string, width: number, height: number, draw: (ctx: Ctx) => void): CanvasTexture {
  let made = cache.get(key);
  if (!made) {
    made = canvasTexture(width, height, draw);
    cache.set(key, made);
  }
  return made;
}

/**
 * A mark as drawn in the scene: its glyph in the reader's colour, their
 * emblem beside it. A new texture each call; whoever asks keeps and frees it.
 */
export function markTexture(kind: number, colour: number, emblem: number): CanvasTexture {
  const art = MARK_ART;
  return canvasTexture(art.width, art.height, (ctx) => {
    const ink = COLOURS[colour % COLOURS.length];
    // A dark halo, so the glyph reads against any part of the painting.
    ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
    ctx.shadowBlur = 8;
    for (let pass = 0; pass < 2; pass++) {
      drawKind(ctx, kind, art.glyphX, art.glyphY, art.glyphPx / 2 - 6, ink);
      drawEmblem(ctx, emblem, art.emblemX, art.emblemY, art.emblemR, ink);
    }
  });
}

/** A thin ring: the cursor on the painting. Tint it with the material's colour. */
export function cursorTexture(): CanvasTexture {
  return texture("cursor", 96, 96, (ctx) => {
    ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
    ctx.shadowBlur = 6;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(48, 48, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(48, 48, 4, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A mark glyph on a dark disc, for the row a reader picks from. Square. */
export function kindTexture(kind: number): CanvasTexture {
  return texture(`kind-${kind}`, 128, 128, (ctx) => {
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(20, 15, 10, 0.92)";
    ctx.fill();
    ctx.strokeStyle = "rgba(233, 220, 192, 0.5)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawKind(ctx, kind, 64, 64, 34, "#f1e7d0");
  });
}

/** A short line of text on a dark plaque. Returns the texture and its width over its height. */
export function plaqueTexture(text: string): { texture: CanvasTexture; aspect: number } {
  const em = 56;
  const known = plaques.get(text);
  if (known) return known;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = fontSpec(em);
  const width = Math.ceil(probe.measureText(text).width + em * 1.6);
  const height = Math.ceil(em * 2);
  const made = texture(`plaque-${text}`, width, height, (ctx) => {
    ctx.beginPath();
    ctx.roundRect(1.5, 1.5, width - 3, height - 3, em * 0.45);
    ctx.fillStyle = "rgba(20, 15, 10, 0.94)";
    ctx.fill();
    ctx.strokeStyle = "rgba(233, 220, 192, 0.5)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = fontSpec(em);
    ctx.fillStyle = "#f1e7d0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, width / 2, height / 2 + em * 0.06);
  });
  const plaque = { texture: made, aspect: width / height };
  plaques.set(text, plaque);
  return plaque;
}
