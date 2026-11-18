import { PAGE } from "../config.js";
import type { BookContent, PlateMeta } from "../content/content.js";
import { INKS, drawEmblem } from "../marks/glyphs.js";
import type { Bookplate } from "../marks/storage.js";
import type { MarginRow } from "./margin.js";
import { tracePinch } from "../ui/handLesson.js";
import { fontSpec } from "./fonts.js";
import { type Line, breakLines, wordOffsets } from "./layout.js";

/**
 * Draws the printed pages onto canvases. All sizes are in ems, so the type
 * keeps its physical size whatever the canvas resolution.
 */

const INK = "#1d1712";
const INK_SOFT = "#54483a";
const SEAL = "#7c241c";
const PAPER = "#eadfc4";

const PAGE_WIDTH_EM = PAGE.marginInnerEm + PAGE.measureEm + PAGE.marginOuterEm;
const PAGE_LINES = 1 + PAGE.headGapLines + PAGE.textLines + PAGE.footGapLines + 1;
const PAGE_HEIGHT_EM = PAGE.marginTopEm + PAGE_LINES * PAGE.leadingEm + PAGE.marginBottomEm;

type Spine = "left" | "right";

interface Sheet {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Canvas pixels per em. */
  em: number;
  /** Left edge of the text column, and its width, in pixels. */
  columnX: number;
  measure: number;
}

/** A sheet of lamp-lit paper. `spine` is the side the binding is on. */
function sheet(spine: Spine, scale = 1): Sheet {
  const em = PAGE.pixelsPerEm * scale;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(PAGE_WIDTH_EM * em);
  canvas.height = Math.round(PAGE_HEIGHT_EM * em);
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);

  // The lamp is above the book: the page falls off towards its foot.
  const fall = ctx.createLinearGradient(0, 0, 0, h);
  fall.addColorStop(0, "rgba(40, 24, 8, 0)");
  fall.addColorStop(1, "rgba(40, 24, 8, 0.2)");
  ctx.fillStyle = fall;
  ctx.fillRect(0, 0, w, h);

  // Shadow in the gutter, and a little at the outer edge.
  const gutterWidth = 2.4 * em;
  const gutter = spine === "left"
    ? ctx.createLinearGradient(0, 0, gutterWidth, 0)
    : ctx.createLinearGradient(w, 0, w - gutterWidth, 0);
  gutter.addColorStop(0, "rgba(30, 18, 6, 0.34)");
  gutter.addColorStop(1, "rgba(30, 18, 6, 0)");
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, w, h);

  const edgeWidth = 0.9 * em;
  const edge = spine === "left"
    ? ctx.createLinearGradient(w, 0, w - edgeWidth, 0)
    : ctx.createLinearGradient(0, 0, edgeWidth, 0);
  edge.addColorStop(0, "rgba(30, 18, 6, 0.1)");
  edge.addColorStop(1, "rgba(30, 18, 6, 0)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);

  const inner = PAGE.marginInnerEm * em;
  const outer = PAGE.marginOuterEm * em;
  return {
    canvas,
    ctx,
    em,
    columnX: spine === "left" ? inner : outer,
    measure: PAGE.measureEm * em,
  };
}

interface TextStyle {
  /** Type size in ems of page type. Never below 1: that is the legibility floor. */
  size?: number;
  italic?: boolean;
  color?: string;
  /** Extra space between letters, in ems of this text's size. */
  tracking?: number;
}

/** Draw one centred line in the text column, shrinking it only if it would not fit. */
function centred(s: Sheet, text: string, yEm: number, style: TextStyle = {}): void {
  const { ctx } = s;
  let size = Math.max(1, style.size ?? 1);
  const setFont = (): void => {
    const px = size * s.em;
    ctx.font = fontSpec(px, style.italic ? "italic" : "normal");
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${(style.tracking ?? 0) * px}px`;
  };
  setFont();
  while (size > 1 && ctx.measureText(text).width > s.measure) {
    size = Math.max(1, size - 0.05);
    setFont();
  }
  ctx.fillStyle = style.color ?? INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, s.columnX + s.measure / 2, yEm * s.em);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

/** A short rule with a lozenge at its middle. */
function ornament(s: Sheet, yEm: number): void {
  const { ctx, em } = s;
  const cx = s.columnX + s.measure / 2;
  const y = yEm * em;
  ctx.strokeStyle = INK_SOFT;
  ctx.fillStyle = INK_SOFT;
  ctx.lineWidth = Math.max(1, em * 0.035);
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 0.5 * em, y);
    ctx.lineTo(cx + dir * 2.6 * em, y);
    ctx.stroke();
  }
  const r = 0.2 * em;
  ctx.beginPath();
  ctx.moveTo(cx, y - r);
  ctx.lineTo(cx + r, y);
  ctx.lineTo(cx, y + r);
  ctx.lineTo(cx - r, y);
  ctx.closePath();
  ctx.fill();
}

/** A printer's hand in the foot margin demonstrates the same pinch used throughout the reader. */
function turnCue(s: Sheet, words: string): void {
  const { ctx, em } = s;
  const y = PAGE_HEIGHT_EM - 2.7, icon = 1.55 * em, gap = 0.55 * em;
  ctx.font = fontSpec(em);
  const width = icon + gap + ctx.measureText(words).width;
  if (width > s.measure) {
    centred(s, words, y);
    return;
  }
  const left = s.columnX + (s.measure - width) / 2;
  ctx.save();
  ctx.translate(left, (y - 0.35) * em);
  ctx.scale(icon / 126, icon / 126);
  ctx.translate(-24, -110);
  tracePinch(ctx, 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(words, left + icon + gap, y * em);
}

/** Right-hand page of the opening spread: the title, and the hint that teaches the pinch. */
export function drawTitlePage(content: BookContent, screenVerb?: "Click" | "Tap", eyeAim = false): HTMLCanvasElement {
  const s = sheet("left");
  const passage = content.roomPassage;
  if (passage) {
    centred(s, passage.chapter, 5.2, { color: INK_SOFT });
    centred(s, passage.title, 8, { size: 1.65, italic: true });
    ornament(s, 10);
    s.ctx.font = fontSpec(s.em * 1.2);
    const lines = breakLines([passage.text], s.measure, (word) => s.ctx.measureText(word).width);
    lines.forEach((line, i) => centred(s, line.words.join(" "), 13 + i * 1.7, { size: 1.2 }));
    centred(s, passage.setting, PAGE_HEIGHT_EM - 5.8, { italic: true, color: SEAL });
  } else {
    centred(s, content.title.toUpperCase(), 6.4, { size: 1.9, tracking: 0.1 });
    centred(s, content.author.toUpperCase(), 8.7, { size: 1.1, tracking: 0.16, color: INK_SOFT });
    ornament(s, 10.9);
    centred(s, content.part, 13.6, { size: 1.3, italic: true });
    centred(s, content.chapter, 15.5, { size: 1.05 });
    centred(s, content.translator, PAGE_HEIGHT_EM - 6.2, { italic: true, color: INK_SOFT });
  }
  if (screenVerb) centred(s, screenVerb + " to turn the page", PAGE_HEIGHT_EM - 2.7);
  else turnCue(s, eyeAim ? "Look here, then pinch" : content.turnHint);

  // The crease travels with the actual leaf as it lifts under either hand.
  const { ctx, canvas, em } = s;
  const fold = em * 1.85, x = canvas.width, y = canvas.height;
  const paper = ctx.createLinearGradient(x - fold, y - fold, x, y);
  paper.addColorStop(0, "#f8eed7");
  paper.addColorStop(1, "#b49c78");
  ctx.fillStyle = paper;
  ctx.strokeStyle = "#907854";
  ctx.lineWidth = em * 0.055;
  ctx.beginPath();
  ctx.moveTo(x - fold, y);
  ctx.quadraticCurveTo(x - fold * 0.42, y - fold * 0.42, x, y - fold);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  return s.canvas;
}

/** Left-hand page of the opening spread. Little type, so half the resolution is enough. */
export function drawHalfTitlePage(content: BookContent): HTMLCanvasElement {
  const s = sheet("right", 0.5);
  if (content.roomPassage) {
    centred(s, content.title, 9.8, { size: 2.1 });
    centred(s, content.author, 12.2, { size: 1.2, tracking: 0.07 });
    ornament(s, 14.4);
    centred(s, content.translator, PAGE_HEIGHT_EM - 4.2, { italic: true, color: INK_SOFT });
    return s.canvas;
  }
  const first = 12.2;
  content.edition.forEach((line, i) => centred(s, line, first + i * 1.75, { size: 1.2, italic: true, color: INK_SOFT }));
  ornament(s, first + content.edition.length * 1.75 + 0.5);
  return s.canvas;
}

/** A page with nothing printed on it. Low resolution: it is only paper. */
export function drawBlankPage(spine: Spine): HTMLCanvasElement {
  return sheet(spine, 0.25).canvas;
}

/** What the foot margin of the chapter page says about the plates and their readers. */
export interface PageMargin {
  /** One row for each plate to speak of, in reading order. The last sits on the foot line. */
  rows: MarginRow[];
  /** The reader's own bookplate, at the outer end of the foot. */
  bookplate: Bookplate | null;
  /** Pressed in as a stamp, once the reader has been inside a plate. */
  stamped: boolean;
}

export interface TextPage {
  canvas: HTMLCanvasElement;
  lines: Line[];
  /** For each text line, where it sits on the page: centre and half height in v (0 at the foot, 1 at the head). */
  bands: { centre: number; half: number }[];
  /** How many lines did not fit the page. 0 when the text fits. */
  overflow: number;
  /** Redraw with a new foot margin. Null leaves the foot of the page empty. */
  setMargin(margin: PageMargin | null): void;
}

/** Rows of the foot margin are this far apart, in ems. */
const FOOT_ROW_EM = 1.38;

/**
 * The foot margin: for each row a seal (if the plate is still sealed), a line,
 * then other readers' emblems. The reader's own bookplate ends the last row.
 */
function drawFoot(s: Sheet, margin: PageMargin): void {
  const { ctx, em } = s;
  const footBaseline = (PAGE_HEIGHT_EM - PAGE.marginBottomEm - 0.2) * em;
  const columnEnd = s.columnX + s.measure;
  let lastRowEnd = columnEnd;

  const plate = margin.bookplate;
  if (plate) {
    const ink = INKS[plate.colour % INKS.length];
    const cx = columnEnd - 0.7 * em;
    const middle = footBaseline - 0.3 * em;
    // The reader's own sign: the one drawn beside every mark they leave. It is
    // ink on paper and nothing to pinch, so it must not look like a button:
    // no solid disc, no frame like a key. It is drawn as a postmark is, two
    // rings struck a little askew.
    ctx.save();
    ctx.translate(cx, middle);
    if (margin.stamped) {
      // Pressed in, once the reader has been inside a plate.
      ctx.rotate(-0.2);
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = ink;
      ctx.lineWidth = em * 0.085;
      ctx.beginPath();
      ctx.arc(0, 0, 0.68 * em, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = em * 0.03;
      ctx.beginPath();
      ctx.arc(0, 0, 0.55 * em, 0, Math.PI * 2);
      ctx.stroke();
      drawEmblem(ctx, plate.emblem, 0, 0, 0.34 * em, ink);
    } else {
      // Not yet used: the place the stamp will go, dotted, with the sign faint inside it.
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = Math.max(1, em * 0.04);
      ctx.setLineDash([em * 0.07, em * 0.11]);
      ctx.beginPath();
      ctx.arc(0, 0, 0.66 * em, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.6;
      drawEmblem(ctx, plate.emblem, 0, 0, 0.34 * em, ink);
    }
    ctx.restore();
    lastRowEnd = cx - 1.1 * em;
  }

  margin.rows.forEach((row, index) => {
    const last = index === margin.rows.length - 1;
    const baseline = footBaseline - (margin.rows.length - 1 - index) * FOOT_ROW_EM * em;
    const middle = baseline - 0.3 * em;
    const end = last ? lastRowEnd : columnEnd;
    let x = s.columnX;

    if (row.sealed && row.line) {
      const r = 0.36 * em;
      ctx.fillStyle = SEAL;
      ctx.beginPath();
      ctx.arc(x + r, middle, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = em * 0.05;
      ctx.beginPath();
      ctx.arc(x + r, middle, r * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      x += r * 2 + 0.45 * em;
    }

    if (row.line) {
      ctx.font = fontSpec(em, "italic");
      ctx.fillStyle = INK_SOFT;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(row.line, x, baseline);
      x += ctx.measureText(row.line).width + 0.55 * em;
    }

    const r = 0.4 * em;
    for (const reader of row.recent) {
      if (x + r * 2 > end) break;
      drawEmblem(ctx, reader.emblem, x + r, middle, r, INKS[reader.colour % INKS.length]);
      x += r * 2 + 0.34 * em;
    }

    if (import.meta.env?.DEV && x - 0.55 * em > end) {
      console.warn(`[book] A row of the foot margin runs ${((x - end) / em).toFixed(1)} em too long: "${row.line}"`);
    }
  });
}

/** The chapter page: heading, justified text, and the sealed count in the foot margin. */
export function drawTextPage(content: BookContent): TextPage {
  const probe = sheet("right");
  probe.ctx.font = fontSpec(probe.em);
  const widthOf = (text: string): number => probe.ctx.measureText(text).width;
  const lines = breakLines(content.page.paragraphs, probe.measure, widthOf, PAGE.indentEm * probe.em);
  const overflow = Math.max(0, lines.length - PAGE.textLines);
  if (overflow > 0) {
    console.error(
      `[book] The page text runs to ${lines.length} lines but the page holds ${PAGE.textLines}. ` +
        "Shorten the text or raise PAGE.textLines in src/config.ts.",
    );
  }

  const lineTopEm = (i: number): number =>
    PAGE.marginTopEm + (1 + PAGE.headGapLines + i) * PAGE.leadingEm;
  const bands = lines.map((_, i) => ({
    // Centred on the lower-case letters, and tall enough for ascenders and descenders.
    centre: 1 - (lineTopEm(i) + PAGE.leadingEm * 0.66) / PAGE_HEIGHT_EM,
    half: (PAGE.leadingEm * 0.42) / PAGE_HEIGHT_EM,
  }));

  const page: TextPage = { canvas: probe.canvas, lines, bands, overflow, setMargin: draw };

  function draw(margin: PageMargin | null): void {
    const s = sheet("right");
    const { ctx, em } = s;
    centred(s, content.page.heading, PAGE.marginTopEm + PAGE.leadingEm * 0.8, { italic: true, color: INK_SOFT });

    ctx.font = fontSpec(em);
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    lines.forEach((line, i) => {
      const x = s.columnX + line.indent;
      const y = (lineTopEm(i) + PAGE.leadingEm * 0.8) * em;
      const offsets = wordOffsets(line, s.measure - line.indent, widthOf);
      line.words.forEach((word, w) => ctx.fillText(word, x + offsets[w], y));
    });

    if (margin) drawFoot(s, margin);

    // Keep the same canvas object, so the texture made from it stays valid.
    page.canvas.getContext("2d")!.drawImage(s.canvas, 0, 0);
  }

  draw(null);
  return page;
}

export interface PlateCaption {
  canvas: HTMLCanvasElement;
  /** Size on the page, in ems. */
  widthEm: number;
  heightEm: number;
}

/** Two lines under the plate: its title, then the painter and year. Transparent ground. */
export function drawPlateCaption(meta: PlateMeta): PlateCaption {
  const em = PAGE.pixelsPerEm;
  const widthEm = PAGE.measureEm;
  const heightEm = PAGE.leadingEm * 2.5;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(widthEm * em);
  canvas.height = Math.round(heightEm * em);
  const s: Sheet = { canvas, ctx: canvas.getContext("2d")!, em, columnX: 0, measure: canvas.width };
  centred(s, meta.title, PAGE.leadingEm * 0.95, { italic: true });
  centred(s, `${meta.artist}, ${meta.year}`, PAGE.leadingEm * 2.05, { color: INK_SOFT });
  return { canvas, widthEm, heightEm };
}

/** Paper mount for the social edition’s tipped-in illustration. The live relief
 * occupies the blank image area and lifts away from the same printed caption. */
export function tippedMount(caption: PlateCaption, imageHeightEm: number, gapEm: number): PlateCaption {
  const em = PAGE.pixelsPerEm, margin = 0.65;
  const widthEm = caption.widthEm + 2 * margin;
  const heightEm = imageHeightEm + gapEm + caption.heightEm + 2 * margin;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(widthEm * em);
  canvas.height = Math.ceil(heightEm * em);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(em, em);
  const left = 0.12, top = 0.12, right = widthEm - 0.17, bottom = heightEm - 0.20, fold = 0.92;
  ctx.shadowColor = "rgba(45,32,18,.46)";
  ctx.shadowOffsetY = 0.09 * em;
  ctx.shadowBlur = 0.09 * em;
  ctx.fillStyle = "#f2e6c8";
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, bottom - fold);
  ctx.lineTo(right - fold, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = "transparent";
  const hinge = ctx.createLinearGradient(left, 0, left + 0.39, 0);
  hinge.addColorStop(0, "#b9aa8e");
  hinge.addColorStop(1, "#f2e6c8");
  ctx.fillStyle = hinge;
  ctx.fillRect(left, top, 0.39, bottom - top);
  ctx.fillStyle = "#cab993";
  ctx.beginPath();
  ctx.moveTo(right - fold, bottom);
  ctx.lineTo(right - fold, bottom - fold);
  ctx.lineTo(right, bottom - fold);
  ctx.fill();
  ctx.drawImage(caption.canvas, margin, margin + imageHeightEm + gapEm, caption.widthEm, caption.heightEm);
  return { canvas, widthEm, heightEm };
}

/** A few centred lines of italic type on a transparent ground: a quiet notice printed on the page. */
export function drawPageNotice(lines: string[]): PlateCaption {
  const em = PAGE.pixelsPerEm;
  const widthEm = PAGE.measureEm;
  const heightEm = PAGE.leadingEm * (lines.length + 0.5);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(widthEm * em);
  canvas.height = Math.round(heightEm * em);
  const s: Sheet = { canvas, ctx: canvas.getContext("2d")!, em, columnX: 0, measure: canvas.width };
  lines.forEach((line, i) => centred(s, line, PAGE.leadingEm * (i + 0.95), { italic: true, color: INK_SOFT }));
  return { canvas, widthEm, heightEm };
}
