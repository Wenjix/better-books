import { describe, expect, it } from "vitest";
import { drawEmblem, drawKind } from "./glyphs.js";
import { EMBLEM_COUNT, KINDS } from "./model.js";

/**
 * A stand-in for a 2D canvas that keeps what was drawn as straight strokes,
 * so a drawing's shape can be reasoned about without a browser. Curves are
 * kept as the chords between their ends, which is enough to tell whether two
 * strokes cross.
 */
interface Segment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

class Recorder {
  readonly strokes: Segment[] = [];
  readonly points: [number, number][] = [];
  readonly log: string[] = [];
  lineWidth = 1;
  strokeStyle = "";
  fillStyle = "";
  lineCap = "";
  lineJoin = "";
  private path: Segment[] = [];
  private start: [number, number] | null = null;
  private at: [number, number] | null = null;

  beginPath(): void {
    this.path = [];
    this.start = null;
    this.at = null;
  }

  moveTo(x: number, y: number): void {
    this.start = [x, y];
    this.at = [x, y];
    this.points.push([x, y]);
    this.log.push(`M${x.toFixed(2)},${y.toFixed(2)}`);
  }

  lineTo(x: number, y: number): void {
    if (this.at) this.path.push({ x0: this.at[0], y0: this.at[1], x1: x, y1: y });
    else this.start = [x, y];
    this.at = [x, y];
    this.points.push([x, y]);
    this.log.push(`L${x.toFixed(2)},${y.toFixed(2)}`);
  }

  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    // The curve stays inside the triangle of its ends and its control point.
    this.points.push([(cx + (this.at?.[0] ?? cx)) / 2, (cy + (this.at?.[1] ?? cy)) / 2], [(cx + x) / 2, (cy + y) / 2]);
    this.lineTo(x, y);
    this.log.push(`Q${cx.toFixed(2)},${cy.toFixed(2)}`);
  }

  arc(cx: number, cy: number, r: number, from: number, to: number, anticlockwise = false): void {
    // Points along the part of the circle that is really swept, the way a canvas sweeps it.
    const turn = Math.PI * 2;
    let sweep = anticlockwise ? from - to : to - from;
    if (Math.abs(to - from) >= turn) sweep = turn;
    else sweep = ((sweep % turn) + turn) % turn;
    for (let i = 0; i <= 24; i++) {
      const a = from + (anticlockwise ? -1 : 1) * sweep * (i / 24);
      this.points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    this.at = [cx + Math.cos(to) * r, cy + Math.sin(to) * r];
    this.start ??= [cx + Math.cos(from) * r, cy + Math.sin(from) * r];
    this.log.push(`A${cx.toFixed(2)},${cy.toFixed(2)},${r.toFixed(2)},${from.toFixed(2)},${to.toFixed(2)},${anticlockwise}`);
  }

  closePath(): void {
    if (this.at && this.start) this.path.push({ x0: this.at[0], y0: this.at[1], x1: this.start[0], y1: this.start[1] });
    this.at = this.start;
    this.log.push("Z");
  }

  stroke(): void {
    this.strokes.push(...this.path);
    this.log.push("stroke");
  }

  fill(): void {
    this.log.push("fill");
  }
}

const R = 100;

function drawing(draw: (ctx: CanvasRenderingContext2D) => void): Recorder {
  const recorder = new Recorder();
  draw(recorder as unknown as CanvasRenderingContext2D);
  return recorder;
}

const kind = (k: number): Recorder => drawing((ctx) => drawKind(ctx, k, 0, 0, R, "#fff"));
const emblem = (e: number): Recorder => drawing((ctx) => drawEmblem(ctx, e, 0, 0, R, "#fff"));

/** Whether two strokes pass through each other: a crossing, not a meeting at a corner or an end. */
function cross(a: Segment, b: Segment): boolean {
  const side = (s: Segment, x: number, y: number): number => (s.x1 - s.x0) * (y - s.y0) - (s.y1 - s.y0) * (x - s.x0);
  const eps = 1e-6;
  const a0 = side(b, a.x0, a.y0);
  const a1 = side(b, a.x1, a.y1);
  const b0 = side(a, b.x0, b.y0);
  const b1 = side(a, b.x1, b.y1);
  return a0 * a1 < -eps && b0 * b1 < -eps;
}

function crossings(recorder: Recorder): number {
  let count = 0;
  recorder.strokes.forEach((a, i) => {
    for (const b of recorder.strokes.slice(i + 1)) if (cross(a, b)) count += 1;
  });
  return count;
}

describe("the six mark glyphs", () => {
  it("draws Terrible without an X: a cross of two strokes reads as 'close'", () => {
    expect(crossings(kind(KINDS.indexOf("Terrible")))).toBe(0);
  });

  it.each(KINDS.map((label, k) => [label, k] as const))("draws %s with no two strokes crossing", (_label, k) => {
    expect(crossings(kind(k))).toBe(0);
  });

  it("draws six different shapes", () => {
    const shapes = new Set(KINDS.map((_, k) => kind(k).log.join(" ")));
    expect(shapes.size).toBe(KINDS.length);
  });

  it.each(KINDS.map((label, k) => [label, k] as const))("keeps %s inside its disc", (_label, k) => {
    for (const [x, y] of kind(k).points) expect(Math.hypot(x, y)).toBeLessThanOrEqual(R * 1.001);
  });
});

describe("the twelve bookplate emblems", () => {
  const all = Array.from({ length: EMBLEM_COUNT }, (_, e) => e);

  // A reader's emblem sits beside their marks and in the page margin. One that
  // reads as a control (a plus, a cross, an arrow) or as a figure is mistaken
  // for a button or a count.
  it.each(all)("draws emblem %i with no two strokes crossing", (e) => {
    expect(crossings(emblem(e))).toBe(0);
  });

  it.each(all)("draws emblem %i as something other than one tall upright stroke: an arrow, or a 1", (e) => {
    // A box has two tall sides and is fine. A lone spine is the figure 1, and with a head it is an arrow.
    const upright = emblem(e).strokes.filter((s) => Math.abs(s.x1 - s.x0) < R * 0.05 && Math.abs(s.y1 - s.y0) > R * 1.2);
    expect(upright.length).not.toBe(1);
  });

  it("draws twelve different shapes", () => {
    const shapes = new Set(all.map((e) => emblem(e).log.join(" ")));
    expect(shapes.size).toBe(EMBLEM_COUNT);
  });

  it.each(all)("keeps emblem %i inside its disc", (e) => {
    const drawn = emblem(e);
    expect(drawn.points.length).toBeGreaterThan(0);
    for (const [x, y] of drawn.points) expect(Math.hypot(x, y)).toBeLessThanOrEqual(R * 1.001);
  });

  it("draws no emblem as rows of level bars, which read as a menu", () => {
    for (const e of all) {
      const strokes = emblem(e).strokes;
      const level = strokes.filter((s) => Math.abs(s.y1 - s.y0) < R * 0.02 && Math.abs(s.x1 - s.x0) > R);
      expect(level.length === strokes.length && level.length >= 3).toBe(false);
    }
  });

  it("draws no emblem as stacked chevrons, which read as 'up'", () => {
    for (const e of all) {
      const strokes = emblem(e).strokes;
      // Two open "roofs", one above the other: four slanted strokes and nothing else.
      const slanted = strokes.filter((s) => Math.abs(s.x1 - s.x0) > R * 0.5 && Math.abs(s.y1 - s.y0) > R * 0.5);
      expect(strokes.length === 4 && slanted.length === 4).toBe(false);
    }
  });
});
