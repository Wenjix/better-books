import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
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
const DISTANCE = 1.4;
const EM = 0.0355;
const PX = 1200;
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
const menuSize = 0.12;
const menuX = -0.222;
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
  private readonly ctx = document.createElement("canvas").getContext("2d")!;
  constructor(demo: boolean, refresh: () => void) {
    this.root.name = "reader-controls";
    this.root.position.set(0, SEAT.eyeHeight, -DISTANCE);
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

  row(y: number, choices: Choice[], height = 0.123): void {
    if (!choices.length) return;
    const total = Math.min(choices.length === 1 ? 0.47 : 0.8, rowWidth(y, height));
    const gap = 0.026;
    const width = (total - gap * (choices.length - 1)) / choices.length;
    choices.forEach((choice, i) => this.tile(choice, (width + gap) * (i - (choices.length - 1) / 2), y, width, height));
  }

  /** Ink and hover caption share one fixed hit area. At the book the icon
   * sits above the page edge so it cannot cover a line of the passage. */
  menuLauncher(open: () => void, teach: boolean, aboveBook: boolean): void {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.ceil(menuSize * PX);
    const ctx = canvas.getContext("2d")!;
    const paint = (pointed: boolean) => {
      const caption = teach || pointed;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(canvas.width / 100, canvas.height / 100);
      ctx.fillStyle = pointed ? "#293c46" : "rgba(28,32,33,0.72)";
      ctx.strokeStyle = pointed ? "#ffe7af" : "#b7b1a4";
      ctx.lineWidth = pointed ? 2.8 : 1.8;
      ctx.beginPath();
      ctx.roundRect(4, 4, 92, 92, 27);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(caption ? 19 : 8, caption ? -2 : 7);
      ctx.scale(caption ? 0.63 : 0.84, caption ? 0.63 : 0.84);
      ctx.lineWidth = 4;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.strokeStyle = "#fff2d7";
      // The curled fingers and raised index read as a hand at the resting size.
      ctx.stroke(
        new Path2D(
          [
            "M39 80 L35 72 L22 54 Q18 48 23 45 Q27 42 31 47 L37 54",
            "L37 27 Q37 21 42 21 Q47 21 47 27 L47 45",
            "L47 41 Q47 36 52 36 Q57 36 57 42 L57 46",
            "L57 44 Q57 39 62 39 Q67 39 67 45 L67 49",
            "Q67 44 72 44 Q77 44 77 51 L77 59 Q77 68 71 76 L70 80 Z",
          ].join(" "),
        ),
      );
      ctx.strokeStyle = "#eac88b";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(42, 27, 12, Math.PI * 1.02, Math.PI * 1.98);
      ctx.stroke();
      ctx.restore();
      if (caption) {
        ctx.font = "500 " + (EM / menuSize) * 100 + "px system-ui";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fff2d7";
        ctx.fillText("Menu", 50, 72);
      }
      ctx.restore();
    };
    paint(false);
    // Its picture changes under the ray, so it keeps a canvas of its own.
    const map = this.texture(canvas);
    this.mount(action("Menu", open), map, () => map.dispose(), menuX, aboveBook ? 0.014 : rows[3], menuSize, menuSize, paint);
  }

  dockActions(choices: Choice[]): void {
    if (!choices.length) return;
    const gap = 0.026;
    const right = rowWidth(rows[3], 0.123) / 2;
    const left = menuX + 0.085 + gap;
    const width = Math.min(0.245, (right - left - gap * (choices.length - 1)) / choices.length);
    choices.forEach((choice, i) => this.tile(choice, left + width / 2 + i * (width + gap), rows[3], width, 0.123));
  }

  /**
   * In the painting Resume takes the menu icon's own place in the footer. At the book that row lies
   * across the open page, a nearer thing than the panel: there Resume sits beside the menu's heading.
   */
  resume(close: () => void, aboveBook: boolean): void {
    if (aboveBook) this.tile(action("Resume", close), resumeAtBook.x, resumeAtBook.y, 0.17, 0.112);
    else this.tile(action("Resume", close), menuX, rows[3], 0.17, 0.112);
  }

  tile(choice: Choice, x: number, y: number, width: number, height: number): Mesh {
    const w = Math.ceil(width * PX),
      h = Math.ceil(height * PX);
    // Everything the picture is drawn from. The same tile asked for again wears the face it had.
    const key = JSON.stringify([choice.label, !!choice.run, !!choice.selected, choice.portrait ?? null, choice.faces ?? null, w, h, this.portraits.naturalWidth > 0]);
    let face = this.faces.get(key);
    if (face) {
      // Most lately used last: the first in line is the first to go.
      this.faces.delete(key);
    } else {
      face = { map: this.texture(this.draw(choice, w, h, width)), users: 0 };
    }
    this.faces.set(key, face);
    face.users += 1;
    const worn = face;
    return this.mount(choice, face.map, () => void (worn.users -= 1), x, y, width, height);
  }

  private texture(canvas: HTMLCanvasElement): CanvasTexture {
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }

  private draw(choice: Choice, w: number, h: number, width: number): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = choice.selected || choice.label.startsWith("👍") ? "#245a9f" : choice.run ? "#20354b" : "#17212a";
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
      ctx.save();
      ctx.translate(offset, 0);
      ctx.beginPath();
      ctx.arc(8 + size / 2, h / 2, size / 2, 0, 2 * Math.PI);
      ctx.clip();
      if (this.portraits.naturalWidth) {
        const half = this.portraits.naturalWidth / 2;
        ctx.drawImage(
          this.portraits,
          (portrait % 2) * half,
          Math.floor(portrait / 2) * half,
          half,
          half,
          8,
          (h - size) / 2,
          size,
          size,
        );
      } else {
        ctx.fillStyle = "#426381";
        ctx.fillRect(0, 0, inset, h);
        ctx.fillStyle = "white";
        ctx.font = EM * PX + "px system-ui";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(["M", "L", "N", "Y"][portrait], 8 + size / 2, h / 2);
      }
      ctx.restore();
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

  private mount(
    choice: Choice,
    map: CanvasTexture,
    release: () => void,
    x: number,
    y: number,
    width: number,
    height: number,
    paintHover?: (pointed: boolean) => void,
  ): Mesh {
    const geometry = new PlaneGeometry(width, height);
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
    this.root.add(mesh);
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
