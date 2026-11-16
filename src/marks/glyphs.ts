import { CanvasTexture, SRGBColorSpace } from "three";
import { fontSpec } from "../book/fonts.js";

/**
 * The drawings: six mark glyphs, twelve bookplate emblems, six colours.
 * All are original, simple line shapes drawn in code. Each mark kind has its
 * own shape, so a mark can be told apart without relying on colour. None of
 * them is a shape an interface already uses for something else.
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
    // Terrible: a jagged bolt, solid. Never a cross: two crossed strokes read as "close".
    const bolt: [number, number][] = [[0.2, -0.92], [-0.5, 0.1], [-0.02, 0.1], [-0.22, 0.92], [0.5, -0.14], [0.04, -0.14]];
    ctx.beginPath();
    bolt.forEach(([x, y], i) => ctx[i === 0 ? "moveTo" : "lineTo"](cx + x * r, cy + y * r));
    ctx.closePath();
    ctx.fill();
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

/**
 * One of the twelve bookplate emblems, centred on (cx, cy) inside radius r.
 *
 * A reader's emblem is drawn small beside each of their marks and in the page
 * margin. None of the twelve may read as a control or as a character: no
 * plus, cross, arrow, chevrons or bars, which were mistaken for a button and
 * for a count. glyphs.test.ts holds that.
 */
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
    case 6: // leaf
      ctx.beginPath();
      ctx.moveTo(cx - 0.64 * r, cy + 0.64 * r);
      ctx.quadraticCurveTo(cx - 0.6 * r, cy - 0.6 * r, cx + 0.64 * r, cy - 0.64 * r);
      ctx.quadraticCurveTo(cx + 0.6 * r, cy + 0.6 * r, cx - 0.64 * r, cy + 0.64 * r);
      ctx.stroke();
      path([[-0.64, 0.64], [0.2, -0.2]]);
      break;
    case 7: // crown
      path([[-0.8, 0.55], [-0.8, -0.45], [-0.4, 0.05], [0, -0.6], [0.4, 0.05], [0.8, -0.45], [0.8, 0.55]], true);
      break;
    case 8: // shield
      ctx.beginPath();
      ctx.moveTo(cx - 0.66 * r, cy - 0.7 * r);
      ctx.lineTo(cx + 0.66 * r, cy - 0.7 * r);
      ctx.lineTo(cx + 0.66 * r, cy + 0.05 * r);
      ctx.quadraticCurveTo(cx + 0.62 * r, cy + 0.62 * r, cx, cy + 0.9 * r);
      ctx.quadraticCurveTo(cx - 0.62 * r, cy + 0.62 * r, cx - 0.66 * r, cy + 0.05 * r);
      ctx.closePath();
      ctx.stroke();
      break;
    case 9:
      for (const radius of [0.85, 0.42]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case 10: // three roundels
      for (const [x, y] of [[0, -0.5], [-0.5, 0.36], [0.5, 0.36]]) {
        ctx.beginPath();
        ctx.arc(cx + x * r, cy + y * r, r * 0.27, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    default: // shell: a fan of ribs under an arch
      ctx.beginPath();
      ctx.arc(cx, cy + 0.42 * r, r * 0.84, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.stroke();
      for (const turn of [-0.25, 0, 0.25]) {
        const a = -Math.PI / 2 + turn * Math.PI;
        path([[0, 0.42], [Math.cos(a) * 0.84, 0.42 + Math.sin(a) * 0.84]]);
      }
      break;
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

/** A row of the list a reader picks from, in ems of its type: the glyph's square at the left, then the words. */
const ROW = { heightEm: 2.05, gapEm: 0.1, padEm: 0.8, px: 56 } as const;
let rowWidthEm = 0;

/**
 * The size of a row of the list, in ems of its type. Every row is as wide as
 * the longest of the six needs, so the list is one tidy column.
 */
export function kindRowSize(labels: readonly string[]): { widthEm: number; heightEm: number } {
  if (rowWidthEm === 0) {
    const probe = document.createElement("canvas").getContext("2d")!;
    probe.font = fontSpec(ROW.px);
    const widest = Math.max(...labels.map((label) => probe.measureText(label).width));
    rowWidthEm = ROW.heightEm + ROW.gapEm + widest / ROW.px + ROW.padEm;
  }
  return { widthEm: rowWidthEm, heightEm: ROW.heightEm };
}

/** One row of the list a reader picks from: a mark's glyph and its words, on a dark plaque. */
export function kindRowTexture(kind: number, labels: readonly string[]): CanvasTexture {
  const size = kindRowSize(labels);
  const width = Math.ceil(size.widthEm * ROW.px);
  const height = Math.ceil(size.heightEm * ROW.px);
  return texture(`kind-row-${kind}`, width, height, (ctx) => {
    ctx.beginPath();
    ctx.roundRect(1.5, 1.5, width - 3, height - 3, ROW.px * 0.45);
    ctx.fillStyle = "rgba(20, 15, 10, 0.94)";
    ctx.fill();
    ctx.strokeStyle = "rgba(233, 220, 192, 0.5)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawKind(ctx, kind, height / 2, height / 2, height * 0.3, "#f1e7d0");
    ctx.font = fontSpec(ROW.px);
    ctx.fillStyle = "#f1e7d0";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(labels[kind] ?? "", (ROW.heightEm + ROW.gapEm) * ROW.px, height / 2 + ROW.px * 0.06);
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
