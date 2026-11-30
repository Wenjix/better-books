import { CanvasTexture, CircleGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Shape, ShapeGeometry, SRGBColorSpace } from "three";
import { SEAT } from "../config.js";
import { PinchTarget } from "../platform/pinch.js";

export interface Choice {
  label: string;
  run?: () => void;
  selected?: boolean;
  portrait?: number;
  faces?: number[];
}
export const action = (label: string, run: () => void): Choice => ({ label, run });
export const DISTANCE = 1.4;
const EM = 0.0355;
export const PX = 1200;
/** A tile that was not there a moment ago takes this long to appear, seconds. One that stays does not blink. */
const APPEAR_SECONDS = 0.14;
/** A tile whose words change where it stands (Like to Liked) only dips: it starts this far along. */
const SWAP_AGE = APPEAR_SECONDS * 0.35;
/**
 * Tile faces kept on the GPU after their panel has gone. A face is drawn and sent once; a panel the
 * reader has seen before is then put up again without drawing or sending anything, so no frame runs long.
 */
const FACE_LIMIT = 48;

/** One tile's picture: its canvas as a texture, and how many tiles on show are wearing it. */
interface Face {
  map: CanvasTexture;
  users: number;
}

export function surfaceCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * PX);
  canvas.height = Math.ceil(height * PX);
  return canvas;
}

export function wrap(text: string, width: number, measure: (word: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (line && measure(line + " " + word) > width) {
        lines.push(line);
        line = word;
      } else line = line ? line + " " + word : word;
    }
    lines.push(line);
  }
  return lines;
}

/** All sheet bounds lie inside the circular cross-section of the forward cone.
 * Even the bottom row leaves a clear gap above the lowered book. */
export const rows = [0.114, -0.035, -0.184, -0.333];
export const menuX = -0.222;
/** Where Resume sits while the book is at reading height: left of the menu's heading, their feet level. */
export const resumeAtBook = { x: -0.24, y: 0.26 };
/** How far a tile has come up, 0 to 1, this long after it was added: quick at first, then settling. */
export function shownAt(age: number): number {
  const t = Math.min(1, Math.max(0, age / APPEAR_SECONDS));
  return 1 - (1 - t) ** 3;
}

export function rowWidth(y: number, height: number): number {
  return Math.min(
    0.8,
    2 * Math.sqrt((DISTANCE * Math.tan((20 * Math.PI) / 180)) ** 2 - (Math.abs(y) + height / 2) ** 2) - 0.015,
  );
}

export class Sheet {
  readonly root = new Group();
  private clean: (() => void)[] = [];
  private readonly faces = new Map<string, Face>();
  /** What stood where in the panel just taken down, and in the one being put up. */
  private before = new Set<string>();
  private placed = new Set<string>();
  /** The same, by place alone, whatever the words. */
  private beforeRects = new Set<string>();
  private placedRects = new Set<string>();
  private appearing: { material: MeshBasicMaterial; age: number; place: string }[] = [];
  /** Tiles still coming up when their panel was redrawn: they carry on from where they were. */
  private carried = new Map<string, number>();
  readonly portraits = new Image();
  readonly glyphs = new Image();
  private readonly ctx = document.createElement("canvas").getContext("2d")!;
  constructor(demo: boolean, refresh: () => void) {
    this.root.name = "reader-controls";
    this.root.position.set(0, SEAT.eyeHeight, -DISTANCE);
    this.glyphs.onload = refresh;
    this.glyphs.src = "./content/ui/painting-tools.png";
    if (demo) {
      this.portraits.onload = refresh;
      this.portraits.src = "./content/demo/profiles.webp";
    }
  }

  clear(): void {
    for (const dispose of this.clean) dispose();
    this.clean = [];
    this.root.clear();
    this.before = this.placed;
    this.placed = new Set();
    this.beforeRects = this.placedRects;
    this.placedRects = new Set();
    this.carried = new Map(this.appearing.map((tile) => [tile.place, tile.age]));
    this.appearing = [];
    // Let the faces longest out of use go, once there are more than are worth keeping.
    for (const [key, face] of this.faces) {
      if (this.faces.size <= FACE_LIMIT) break;
      if (face.users > 0) continue;
      face.map.dispose();
      this.faces.delete(key);
    }
  }

  /** Each frame: bring up the tiles that have just been added. */
  animate(dt: number): void {
    if (this.appearing.length === 0) return;
    let settled = true;
    for (const tile of this.appearing) {
      tile.age += Math.min(dt, 0.05);
      tile.material.opacity = shownAt(tile.age);
      if (tile.age < APPEAR_SECONDS) settled = false;
    }
    if (settled) this.appearing = [];
  }

  lines(text: string, width: number): string[] {
    this.ctx.font = "500 " + EM * PX + "px system-ui";
    return wrap(text, (width - 0.026) * PX, (s) => this.ctx.measureText(s).width);
  }

  /** A display-only caption for a spatial control. */
  legend(text: string, x: number, y: number) {
    const font = "500 " + EM * PX + "px system-ui";
    this.ctx.font = font;
    const height = 0.055;
    const span = rowWidth(y, height);
    const width = Math.min(span, this.ctx.measureText(text).width / PX + 0.033);
    const canvas = surfaceCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#213029";
    ctx.beginPath();
    ctx.roundRect(1, 1, canvas.width - 2, canvas.height - 2, canvas.height / 2);
    ctx.fill();
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff6e4";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 16);
    const centre = Math.max((width - span) / 2, Math.min((span - width) / 2, x));
    const mesh = this.mount({ label: text }, canvas, centre, y, width, height);
    mesh.name = "Hint · " + text;
    mesh.pointerEvents = "none";
    mesh.renderOrder = 65;
    mesh.visible = false;
    return mesh;
  }

  row(y: number, choices: Choice[], height = 0.123): void {
    if (!choices.length) return;
    const total = Math.min(choices.length === 1 ? 0.47 : 0.8, rowWidth(y, height));
    const gap = 0.026;
    const width = (total - gap * (choices.length - 1)) / choices.length;
    choices.forEach((choice, i) => this.tile(choice, (width + gap) * (i - (choices.length - 1) / 2), y, width, height));
  }

  /** A miss between neighbouring controls lands at the rail, above the painting. */
  guardRail(points: readonly (readonly [number, number])[], height: number): void {
    if (points.length < 2) return;
    const shape = new Shape();
    shape.moveTo(points[0][0], points[0][1] + height / 2);
    for (const [x, y] of points.slice(1)) shape.lineTo(x, y + height / 2);
    for (const [x, y] of [...points].reverse()) shape.lineTo(x, y - height / 2);
    shape.closePath();
    const guard = new Mesh(new ShapeGeometry(shape), new MeshBasicMaterial({ visible: false }));
    guard.name = "Control spacing";
    guard.pointerEvents = "auto";
    guard.pointerEventsOrder = 1;
    guard.userData.actionable = false;
    this.root.add(guard);
    this.clean.push(() => {
      guard.geometry.dispose();
      guard.material.dispose();
    });
  }

  place(choice: Choice, x: number, y: number, width: number): void {
    const height = 0.106;
    const canvas = surfaceCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    const w = canvas.width, h = canvas.height;
    const paint = (hot: boolean) => {
      ctx.clearRect(0, 0, w, h);
      ctx.font = "500 " + 0.034 * PX + "px system-ui";
      const ink = Math.min(w - 4, ctx.measureText(choice.label).width + 22);
      ctx.beginPath();
      ctx.roundRect((w - ink) / 2, h * 0.23, ink, h * 0.54, h * 0.27);
      ctx.fillStyle = hot ? "#ffe2a0" : "#26342dea";
      ctx.fill();
      ctx.fillStyle = hot ? "#25362f" : "#fff5dd";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(choice.label, w / 2, h / 2, ink - 12);
    };
    paint(false);
    const spot = this.mount(choice, canvas, x, y, width, height, paint);
    if (!choice.run) spot.pointerEvents = "none";
  }

  /**
   * In the painting Resume takes the menu icon's own place in the footer. At the book that row lies
   * across the open page, a nearer thing than the panel: there Resume sits beside the menu's heading.
   */
  resume(close: () => void, aboveBook = false): void {
    if (aboveBook) this.tile(action("Resume", close), resumeAtBook.x, resumeAtBook.y, 0.17, 0.112);
    else this.tile(action("Resume", close), menuX, rows[3], 0.17, 0.112);
  }

  drawFace(ctx: CanvasRenderingContext2D, portrait: number, x: number, y: number, size: number): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, 2 * Math.PI);
    ctx.clip();
    if (this.portraits.naturalWidth) {
      const half = this.portraits.naturalWidth / 2;
      ctx.drawImage(this.portraits, (portrait % 2) * half, Math.floor(portrait / 2) * half, half, half, x, y, size, size);
    } else {
      ctx.fillStyle = "#426381";
      ctx.fillRect(x, y, size, size);
      ctx.fillStyle = "white";
      ctx.font = "600 " + size * 0.62 + "px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(["M", "L", "N", "Y"][portrait], x + size / 2, y + size / 2);
    }
    ctx.restore();
  }

  tile(choice: Choice, x: number, y: number, width: number, height: number, parent = this.root): Mesh {
    const w = Math.ceil(width * PX),
      h = Math.ceil(height * PX);
    // Everything the picture is drawn from. The same tile asked for again wears the face it had.
    const key = JSON.stringify([choice.label, !!choice.run, !!choice.selected, choice.portrait ?? null, choice.faces ?? null, w, h, this.portraits.naturalWidth > 0]);
    let face = this.faces.get(key);
    if (face) {
      // Most lately used last: the first in line is the first to go.
      this.faces.delete(key);
    } else {
      face = { map: this.texture(this.draw(choice, width, height)), users: 0 };
    }
    this.faces.set(key, face);
    face.users += 1;
    const worn = face;
    return this.mountMap(choice, face.map, () => void (worn.users -= 1), x, y, width, height, undefined, parent);
  }

  private texture(canvas: HTMLCanvasElement): CanvasTexture {
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }

  private draw(choice: Choice, width: number, height: number): HTMLCanvasElement {
    const canvas = surfaceCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    const w = canvas.width,
      h = canvas.height;
    ctx.fillStyle = choice.selected || choice.label.startsWith("Like ") ? "#245a9f" : choice.run ? "#20354b" : "#17212a";
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, 16);
    ctx.fill();
    ctx.strokeStyle = choice.selected ? "#a1d0ff" : "#84959f";
    ctx.lineWidth = 3;
    ctx.stroke();
    let inset = 0;
    const portraits = choice.faces ?? (choice.portrait === undefined ? [] : [choice.portrait]);
    for (const portrait of portraits) {
      const size = Math.min(h - 14, EM * PX * 1.5);
      const offset = inset;
      inset += size * 0.72 + 8;
      this.drawFace(ctx, portrait, offset + 8, (h - size) / 2, size);
    }
    ctx.font = "500 " + EM * PX + "px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff9eb";
    const lines = this.lines(choice.label, width - inset / PX);
    const pitch = EM * PX * 1.08;
    lines.forEach((line, i) => ctx.fillText(line, (w + inset) / 2, h / 2 + (i - (lines.length - 1) / 2) * pitch));
    if (choice.selected) {
      // Keep a shape cue for the selected Like or sentence when colour is hard to distinguish.
      ctx.strokeStyle = "#fff9eb";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(w - 27, 16);
      ctx.lineTo(w - 21, 22);
      ctx.lineTo(w - 11, 10);
      ctx.stroke();
    }
    return canvas;
  }

  /** A control with a canvas of its own, which it may repaint (under the ray, or as it changes). */
  mount(
    choice: Choice,
    canvas: HTMLCanvasElement,
    x: number,
    y: number,
    width: number,
    height: number,
    paintHover?: (pointed: boolean) => void,
    parent = this.root,
    disc = false,
  ) {
    const map = this.texture(canvas);
    return this.mountMap(choice, map, () => map.dispose(), x, y, width, height, paintHover, parent, disc);
  }

  private mountMap(
    choice: Choice,
    map: CanvasTexture,
    release: () => void,
    x: number,
    y: number,
    width: number,
    height: number,
    paintHover?: (pointed: boolean) => void,
    parent = this.root,
    disc = false,
  ) {
    const geometry = disc ? new CircleGeometry(width / 2, 48) : new PlaneGeometry(width, height);
    const material = new MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 50;
    mesh.name = choice.label;
    mesh.position.set(x, y, 0);
    // A visible panel also shields the artwork beneath its non-interactive text.
    mesh.pointerEvents = "auto";
    mesh.userData.actionable = !!choice.run;
    mesh.pointerEventsOrder = 2;
    parent.add(mesh);
    // A tile that stood here before the panel was redrawn is simply there. A new one comes up quickly
    // from nothing; one that takes another's place comes up from most of the way, so the place never looks empty.
    const rect = [x, y, width, height].join("|");
    const place = choice.label + "|" + rect;
    this.placed.add(place);
    this.placedRects.add(rect);
    const age = this.before.has(place) ? this.carried.get(place) : this.beforeRects.has(rect) ? SWAP_AGE : 0;
    if (age !== undefined) {
      material.opacity = shownAt(age);
      this.appearing.push({ material, age, place });
    }
    const target =
      choice.run &&
      new PinchTarget(mesh, {
        onPinch: choice.run,
        onHover: (hot) => {
          if (paintHover) {
            paintHover(hot);
            map.needsUpdate = true;
          } else {
            material.color.set(hot ? 0xc3e4ff : 0xffffff);
            mesh.scale.setScalar(hot ? 1.012 : 1);
          }
        },
      });
    this.clean.push(() => {
      target?.dispose();
      release();
      geometry.dispose();
      material.dispose();
      mesh.removeFromParent();
    });
    return mesh;
  }
}
