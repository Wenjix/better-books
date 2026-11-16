import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
  type Texture,
  Vector3,
} from "three";
import { PAGE, SEAT } from "../config.js";
import { checkPanel } from "../dev/panelCheck.js";
import type { Activatable } from "../experience/machine.js";
import { type Direction, angleFromForward, directionOf, nearestWithin, placePanel, pointAt, spanAt } from "../notes/placement.js";
import { type PinchInfo, PinchTarget } from "../platform/pinch.js";
import type { PlateScene } from "../relief/scene.js";
import { TUNABLES } from "../tunables.js";
import type { MarksClient, Source } from "./client.js";
import { FEATURE_LIKES } from "./flags.js";
import { MARK_ART, cursorTexture, kindRowSize, kindRowTexture, markTexture, plaqueTexture } from "./glyphs.js";
import { KINDS, MARKS_PER_DEVICE, type Mark, VISIBLE_MARKS, chooseVisible, markLabel, nudgeApart } from "./model.js";
import { placeList } from "./pickerList.js";
import type { LocalStore } from "./storage.js";

/**
 * The marks inside a plate.
 *
 * A reader points at the painting and pinches. A list of the six marks opens
 * beside that spot, each row a glyph and its words; a pinch on one leaves that
 * mark there, for this reader and the next. Nobody types anything.
 *
 * The whole view is one large unseen target. It reports each pointer's ray;
 * the scene turns the ray into a point of the picture and a place on the real
 * surface, so the cursor and the marks sit on the painting in stereo. Marks
 * are kept as picture coordinates and pinned again whenever the surface
 * moves, so they stay on their detail when the plate opens or a tunable changes.
 */

/** Marks and the cursor ride this fraction of the way from the surface towards the eye. */
const NUDGE = 0.04;
/** The unseen target is farther than anything else, so rings, the book and an open note are met first. */
const SURFACE_RADIUS = 60;
const LIMIT_LINE = "Your three marks are placed.";
const FAILED_LINE = "That mark could not be left.";
const NOTICE_SECONDS = 3;
/** A hand's cursor goes if its ray has said nothing for this long. */
const STALE_SECONDS = 0.5;

export interface MarksEvents {
  /** The reader chose a glyph and the mark is on the painting. */
  onPlace?: (mark: Mark) => void;
  /** The marks for a plate arrived, from the service or the snapshot. */
  onLoaded?: () => void;
}

interface Drawn {
  mark: Mark;
  group: Group;
  mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  direction: Direction;
}

interface Pointer {
  cursor: Mesh<PlaneGeometry, MeshBasicMaterial>;
  source: PinchInfo["source"];
  seen: number;
  onCanvas: boolean;
  /** Index into `drawn` of the mark being pointed at, or -1. */
  mark: number;
}

/** One row of the list: a mark's glyph and its words, and the unseen sheet that takes the pinch. */
interface Glyph {
  group: Group;
  face: Mesh<PlaneGeometry, MeshBasicMaterial>;
  hit: Mesh<PlaneGeometry, MeshBasicMaterial>;
  target: PinchTarget;
  hover: number;
}

/** One short line of text on a dark plaque, hung at the notes' distance. */
class Plaque {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  text: string | null = null;
  direction: Direction = { az: 0, el: 0 };
  width = 0;
  height = 0;
  private alpha = 0;
  private wanted = false;

  constructor() {
    this.mesh = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    this.mesh.name = "mark-plaque";
    this.mesh.renderOrder = 26;
    this.mesh.visible = false;
  }

  /** The size of a line of text on its plaque, in degrees, before it is shown. */
  static size(text: string): { widthDeg: number; heightDeg: number; width: number; height: number } {
    const distance = TUNABLES.noteDistanceM;
    const height = 2 * PAGE.minEmPerMetre * distance;
    const width = height * plaqueTexture(text).aspect;
    const degrees = (size: number): number => (2 * Math.atan(size / (2 * distance)) * 180) / Math.PI;
    return { width, height, widthDeg: degrees(width), heightDeg: degrees(height) };
  }

  show(text: string, direction: Direction, eye: Vector3): void {
    if (text !== this.text) {
      this.text = text;
      this.mesh.material.map = plaqueTexture(text).texture;
      this.mesh.material.needsUpdate = true;
      const size = Plaque.size(text);
      this.width = size.width;
      this.height = size.height;
      this.mesh.scale.set(size.width, size.height, 1);
    }
    this.direction = direction;
    pointAt(direction, TUNABLES.noteDistanceM, this.mesh.position).add(eye);
    this.mesh.lookAt(eye);
    checkPanel("line of text by a mark", this.mesh.position);
    this.wanted = true;
  }

  hide(): void {
    this.wanted = false;
  }

  get shown(): boolean {
    return this.wanted;
  }

  get opacity(): number {
    return this.alpha;
  }

  update(dt: number): void {
    this.alpha = Math.min(1, Math.max(0, this.alpha + (this.wanted ? dt : -dt) / 0.15));
    this.mesh.visible = this.alpha > 0;
    this.mesh.material.opacity = this.alpha;
  }
}

export class MarksLayer implements Activatable {
  /** Add this under the stage: the surface and the glyphs take pinches. */
  readonly root = new Group();

  private scene: PlateScene | null = null;
  private plate: string | null = null;
  private enabled = false;
  private sinceEnabled = 0;
  private appear = 0;
  private time = 0;

  /** Every mark known for this plate; `drawn` is the chosen few. */
  private all: Mark[] = [];
  private placing: Mark[] = [];
  private drawn: Drawn[] = [];
  private loaded = false;
  private loadToken = 0;
  private layoutKey = "";
  private listSource: Source = "none";

  private picker: { u: number; v: number; age: number; centre: Direction } | null = null;
  private pickerAlpha = 0;
  private hoveredKind: number | null = null;
  /** A note is open: pointing at a mark shows no label over it. */
  private quiet = false;
  private notice: { text: string; direction: Direction; left: number } | null = null;

  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly scratch = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly corner = new Vector3();
  private readonly quad = new PlaneGeometry(1, 1);
  private readonly textures = new Map<string, Texture>();
  private readonly pointers = new Map<number, Pointer>();
  private readonly surface: PinchTarget;
  private readonly glyphs: Glyph[];
  private readonly pickerGroup = new Group();
  private readonly pin: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly plaque = new Plaque();
  private readonly leader: Line<BufferGeometry, LineBasicMaterial>;

  constructor(
    private readonly client: MarksClient,
    private readonly store: LocalStore,
    private readonly events: MarksEvents = {},
  ) {
    this.root.name = "marks";

    const shell = new Mesh(
      new SphereGeometry(SURFACE_RADIUS, 16, 12),
      new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: BackSide }),
    );
    shell.name = "mark-surface";
    shell.position.copy(this.eye);
    this.surface = new PinchTarget(shell, {
      onPinch: (info) => this.pinchSurface(info),
      onMove: (info) => this.moveOnSurface(info),
      onLeave: (pointerId) => this.forget(pointerId),
      handCursor: false,
      enabled: false,
    });

    // The list of six. Each row shows its glyph and its words at once, so nothing has to be
    // pointed at to be understood; the whole row, and the gap under it, takes the pinch.
    this.pickerGroup.name = "mark-picker";
    this.pickerGroup.visible = false;
    this.glyphs = KINDS.map((_, kind) => {
      const face = new Mesh(
        this.quad,
        new MeshBasicMaterial({ map: kindRowTexture(kind, KINDS), transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
      );
      face.renderOrder = 24;
      const hit = new Mesh(this.quad, new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.name = `mark-glyph-${kind}`;
      hit.position.z = 0.0005;
      const group = new Group();
      group.add(face, hit);
      this.pickerGroup.add(group);
      const glyph: Glyph = {
        group,
        face,
        hit,
        hover: 0,
        target: new PinchTarget(hit, {
          onPinch: () => this.choose(kind),
          onHover: (hovered) => {
            if (hovered) this.hoveredKind = kind;
            else if (this.hoveredKind === kind) this.hoveredKind = null;
          },
          enabled: false,
        }),
      };
      return glyph;
    });

    // A ring on the painting where the mark will go, while the row is open.
    // It is drawn over the list: straight ahead the list has no room to stand clear of it.
    this.pin = new Mesh(
      this.quad,
      new MeshBasicMaterial({ map: cursorTexture(), transparent: true, opacity: 0, depthTest: false, depthWrite: false, color: 0xffd28a }),
    );
    this.pin.name = "mark-pin";
    this.pin.renderOrder = 27;
    this.pin.visible = false;

    const points = new BufferGeometry();
    points.setAttribute("position", new BufferAttribute(new Float32Array(6), 3));
    this.leader = new Line(
      points,
      new LineBasicMaterial({ color: 0xe9dcc0, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    this.leader.renderOrder = 25;
    this.leader.frustumCulled = false;
    this.leader.visible = false;

    this.root.add(shell, this.pin, this.pickerGroup, this.leader, this.plaque.mesh);
  }

  // --- For the experience ------------------------------------------------------

  /** Switch to a plate's marks, or to none. Nothing is asked of the service until the plate is opened. */
  setPlate(scene: PlateScene | null, plate: string | null): void {
    this.cancelPicker();
    this.all = [];
    this.placing = [];
    this.clearDrawn();
    this.loadToken += 1;
    this.scene = scene;
    this.plate = plate;
    this.loaded = false;
    this.listSource = "none";
    this.notice = null;
    // A plate swapped in while this one is open (a reload from the debug panel)
    // gets no new "enabled" from the state machine: ask for its marks here.
    if (this.enabled && scene && plate) this.setEnabled(true);
  }

  /** The state machine: on while the plate is open and settled. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.sinceEnabled = 0;
    this.surface.setEnabled(enabled && this.scene !== null);
    if (!enabled) {
      this.cancelPicker();
      this.notice = null;
      for (const id of [...this.pointers.keys()]) this.forget(id);
      return;
    }
    // The plate is open: now, and only now, its marks may be asked for.
    if (!this.loaded && this.plate) {
      this.loaded = true;
      void this.load(this.plate);
    }
  }

  /** While a note is open, pointing at a mark shows no label: one overlay at a time. */
  setQuiet(quiet: boolean): void {
    this.quiet = quiet;
  }

  cancelPicker(): void {
    if (!this.picker) return;
    this.picker = null;
    this.hoveredKind = null;
    for (const glyph of this.glyphs) glyph.target.setEnabled(false);
  }

  /** Every mark known for the open plate, the reader's own among them. */
  get marks(): readonly Mark[] {
    return [...this.all, ...this.placing];
  }

  /** Ids of this reader's own marks here, those still on their way to the service included. */
  get ownIds(): Set<string> {
    const kept = this.plate ? this.store.ownMarks(this.plate) : [];
    return new Set([...kept, ...this.placing].map((m) => m.id));
  }

  /** Where the marks came from: the service, the snapshot in the build, or this device alone. */
  get source(): Source {
    return this.listSource;
  }

  /** Whether this reader may still leave a mark here. */
  get canMark(): boolean {
    if (!this.plate) return false;
    return this.store.ownMarks(this.plate).length + this.placing.length < MARKS_PER_DEVICE;
  }

  // --- For checks and the debug panel -------------------------------------------

  get pickerOpen(): boolean {
    return this.picker !== null;
  }

  /** The line of text showing, if any. */
  get line(): string | null {
    return this.plaque.shown ? this.plaque.text : null;
  }

  /** How far the farthest corner of each row of the open list is from straight ahead, degrees. */
  pickerAngles(): number[] {
    if (!this.picker) return [];
    this.pickerGroup.updateWorldMatrix(true, true);
    return this.glyphs.map((glyph) => {
      let farthest = 0;
      for (const x of [-0.5, 0.5]) {
        for (const y of [-0.5, 0.5]) {
          glyph.face.localToWorld(this.corner.set(x, y, 0)).sub(this.eye);
          farthest = Math.max(farthest, angleFromForward(directionOf(this.corner)));
        }
      }
      return farthest;
    });
  }

  /** Where the middle of each row of the list is, in world space. */
  glyphPositions(): Vector3[] {
    this.pickerGroup.updateWorldMatrix(true, true);
    return this.glyphs.map((glyph) => glyph.group.getWorldPosition(new Vector3()));
  }

  /** The words on each row of the list, top to bottom: all six are shown whenever it is open. */
  get pickerLabels(): string[] {
    return this.picker ? [...KINDS] : [];
  }

  /** Where each drawn mark is right now, in world space. */
  markPositions(): { id: string; u: number; v: number; kind: number; position: Vector3 }[] {
    this.layout(true);
    return this.drawn.map((d) => ({ id: d.mark.id, u: d.mark.u, v: d.mark.v, kind: d.mark.kind, position: d.group.position.clone() }));
  }

  /** Pinch a point of the picture, as a ray from the eye would. */
  pinchAt(u: number, v: number): void {
    if (!this.scene) return;
    const direction = this.scene.anchor(u, v, new Vector3()).sub(this.eye).normalize();
    this.pinchSurface({ point: new Vector3(), ray: { origin: this.eye.clone(), direction }, source: "screen", pointerId: -1 });
  }

  /** Pinch one of the six glyphs of the open row. */
  choose(kind: number): void {
    const picker = this.picker;
    if (!picker) return;
    this.cancelPicker();
    this.place(picker.u, picker.v, kind);
  }

  // --- Each frame -------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    const t = TUNABLES;

    // Marks wait as the rings do, so they do not compete with the reveal.
    if (this.enabled) this.sinceEnabled += dt;
    const showing = this.enabled && this.sinceEnabled >= t.hotspotDelaySeconds;
    this.appear = Math.min(1, Math.max(0, this.appear + (showing ? dt : -dt * 4)));
    this.layout(false);
    const pointedAt = this.pointedMark();
    this.drawn.forEach((d, i) => {
      d.group.visible = this.appear > 0;
      d.mesh.material.opacity = this.appear * (i === pointedAt ? 1 : 0.9);
    });

    // The list of six: closes by itself.
    if (this.picker) {
      this.picker.age += dt;
      if (this.picker.age >= t.pickerSeconds) this.cancelPicker();
    }
    this.pickerAlpha = Math.min(1, Math.max(0, this.pickerAlpha + (this.picker ? dt : -dt) / 0.15));
    this.pickerGroup.visible = this.pin.visible = this.pickerAlpha > 0;
    if (this.pickerAlpha > 0) {
      const row = this.rowSize();
      this.glyphs.forEach((glyph, kind) => {
        const target = kind === this.hoveredKind ? 1 : 0;
        glyph.hover += (target - glyph.hover) * (1 - Math.exp(-dt * 14));
        // The row pointed at brightens and swells a little; the others sit back.
        glyph.face.scale.set(row.width * (1 + 0.035 * glyph.hover), row.height * (1 + 0.035 * glyph.hover), 1);
        glyph.face.material.color.setScalar(0.8 + 0.2 * glyph.hover);
        glyph.face.material.opacity = this.pickerAlpha * (0.9 + 0.1 * glyph.hover);
      });
      this.pin.material.opacity = this.pickerAlpha * (0.7 + 0.3 * Math.sin(this.time * 5));
    }

    // Cursors: one for each pointer on the painting.
    for (const [id, pointer] of this.pointers) {
      if (pointer.source === "xr" && this.time - pointer.seen > STALE_SECONDS) {
        this.forget(id);
        continue;
      }
      pointer.cursor.visible = pointer.onCanvas && !this.picker;
    }

    // One quiet line at a time: a notice, or the mark pointed at. The open list needs none:
    // every row carries its own words.
    if (this.notice) {
      this.notice.left -= dt;
      if (this.notice.left <= 0) this.notice = null;
    }
    let leaderTo: Vector3 | null = null;
    if (this.notice && !this.picker) {
      this.plaque.show(this.notice.text, this.notice.direction, this.eye);
    } else if (pointedAt >= 0 && !this.picker && !this.quiet) {
      const spot = this.drawn[pointedAt];
      const text = this.labelOf(spot.mark);
      const size = Plaque.size(text);
      this.plaque.show(text, placePanel(spot.direction, size, { clearDeg: 2.5 }), this.eye);
      leaderTo = spot.group.position;
    } else {
      this.plaque.hide();
    }
    this.plaque.update(dt);
    this.leader.visible = leaderTo !== null && this.plaque.opacity > 0;
    if (leaderTo) {
      this.leader.material.opacity = this.plaque.opacity * 0.7;
      this.drawLeader(leaderTo);
    }
  }

  // --- The surface ------------------------------------------------------------

  private pinchSurface(info: PinchInfo): void {
    const scene = this.scene;
    if (!scene || !this.enabled) return;
    // Marks take a pinch once they have faded in, the same wait the rings keep:
    // before then a spot can hide a mark just left or one still on its way.
    if (this.appear < 0.5) return;
    // Anything but a glyph closes the row.
    if (this.picker) {
      this.cancelPicker();
      return;
    }
    const hit = scene.pick(info.ray.origin, info.ray.direction);
    if (!hit) return;
    const direction = directionOf(this.scratch.copy(hit.position).sub(this.eye));
    const mark = this.markNear(direction);
    if (mark >= 0) {
      if (FEATURE_LIKES) this.like(this.drawn[mark].mark);
      return;
    }
    if (!this.canMark) {
      const size = Plaque.size(LIMIT_LINE);
      this.notice = { text: LIMIT_LINE, direction: placePanel(direction, size, { clearDeg: 2.5 }), left: NOTICE_SECONDS };
      return;
    }
    this.openPicker(hit.u, hit.v, hit.position, direction);
  }

  private moveOnSurface(info: PinchInfo): void {
    const scene = this.scene;
    if (!scene || !this.enabled) return;
    const pointer = this.pointer(info);
    pointer.seen = this.time;
    const hit = scene.pick(info.ray.origin, info.ray.direction);
    pointer.onCanvas = hit !== null;
    pointer.mark = -1;
    if (!hit) return;
    this.pinTo(pointer.cursor, hit.position, 1.1);
    pointer.mark = this.markNear(directionOf(this.scratch.copy(hit.position).sub(this.eye)));
  }

  /** The drawn mark within reach of a direction, once the marks have faded in. */
  private markNear(direction: Direction): number {
    if (this.appear < 0.5) return -1;
    return nearestWithin(direction, this.drawn.map((d) => d.direction), TUNABLES.markHitDeg);
  }

  private pointer(info: PinchInfo): Pointer {
    let pointer = this.pointers.get(info.pointerId);
    if (!pointer) {
      const cursor = new Mesh(
        this.quad,
        new MeshBasicMaterial({ map: cursorTexture(), transparent: true, opacity: 0.85, depthWrite: false }),
      );
      cursor.name = "mark-cursor";
      cursor.visible = false;
      this.root.add(cursor);
      pointer = { cursor, source: info.source, seen: this.time, onCanvas: false, mark: -1 };
      this.pointers.set(info.pointerId, pointer);
    }
    return pointer;
  }

  private forget(pointerId: number): void {
    const pointer = this.pointers.get(pointerId);
    if (!pointer) return;
    pointer.cursor.removeFromParent();
    pointer.cursor.material.dispose();
    this.pointers.delete(pointerId);
  }

  /** The mark the freshest pointer is on, or -1. */
  private pointedMark(): number {
    let best = -1;
    let seen = Number.NEGATIVE_INFINITY;
    for (const pointer of this.pointers.values()) {
      if (pointer.mark >= 0 && pointer.mark < this.drawn.length && pointer.seen > seen) {
        best = pointer.mark;
        seen = pointer.seen;
      }
    }
    return best;
  }

  /** Put a flat thing on the surface at a point, a little towards the eye, facing it, `degrees` across. */
  private pinTo(object: Mesh, position: Vector3, degrees: number): void {
    object.position.copy(position).lerp(this.eye, NUDGE);
    object.scale.setScalar(spanAt(object.position.distanceTo(this.eye), degrees));
    object.lookAt(this.eye);
  }

  // --- The list of six ----------------------------------------------------------

  /**
   * The size of a row, the spacing of the rows and the size of the whole list, in metres at the list's
   * distance and in degrees. The type is never smaller than the legibility floor, whatever the tunables say.
   */
  private rowSize(): { width: number; height: number; pitch: number; widthDeg: number; heightDeg: number } {
    const t = TUNABLES;
    const distance = t.pickerDistanceM;
    const ems = kindRowSize(KINDS);
    const height = Math.max(spanAt(distance, t.pickerRowDeg), ems.heightEm * PAGE.minEmPerMetre * distance);
    const width = (ems.widthEm / ems.heightEm) * height;
    const pitch = Math.max(spanAt(distance, t.pickerPitchDeg), height);
    const degrees = (size: number): number => (2 * Math.atan(size / (2 * distance)) * 180) / Math.PI;
    return { width, height, pitch, widthDeg: degrees(width), heightDeg: degrees(pitch * (this.glyphs.length - 1) + height) };
  }

  private openPicker(u: number, v: number, position: Vector3, spot: Direction): void {
    const t = TUNABLES;
    const row = this.rowSize();
    // Beside the spot, not over it, and every corner within 20 degrees of straight ahead.
    const centre = placeList(spot, row);
    this.picker = { u, v, age: 0, centre };
    this.notice = null;

    pointAt(centre, t.pickerDistanceM, this.pickerGroup.position).add(this.eye);
    this.pickerGroup.lookAt(this.eye);
    checkPanel("list of marks", this.pickerGroup.position);
    this.glyphs.forEach((glyph, i) => {
      glyph.group.position.set(0, ((this.glyphs.length - 1) / 2 - i) * row.pitch, 0);
      glyph.face.scale.set(row.width, row.height, 1);
      glyph.hit.scale.set(row.width, row.pitch, 1);
      glyph.hover = 0;
      glyph.target.setEnabled(true);
    });
    this.pinTo(this.pin, position, 2.2);
  }

  // --- Leaving a mark -----------------------------------------------------------

  private place(u: number, v: number, kind: number): void {
    const plate = this.plate;
    if (!plate || !this.canMark) return;
    // It is on the painting at once; the service catches up behind it.
    const { emblem, colour } = this.store.bookplate;
    const provisional: Mark = {
      id: `placing.${this.time}.${this.placing.length}`,
      plate,
      u,
      v,
      kind,
      emblem,
      colour,
      createdAt: new Date().toISOString(),
      likes: 0,
    };
    this.placing.push(provisional);
    this.redraw();
    this.events.onPlace?.(provisional);

    const token = this.loadToken;
    const settle = (kept: Mark | null): void => {
      if (token !== this.loadToken) return; // the plate changed while the post was out
      this.placing = this.placing.filter((m) => m !== provisional);
      // A repeat post returns the mark already here, maybe with fresher likes:
      // keep one entry, and take the service's newer copy.
      if (kept) {
        const at = this.all.findIndex((m) => m.id === kept.id);
        if (at >= 0) this.all[at] = kept;
        else this.all.push(kept);
      }
      this.redraw();
    };
    this.client.post(plate, { u, v, kind }).then(
      (mark) => settle(mark),
      () => {
        settle(null);
        const size = Plaque.size(FAILED_LINE);
        const direction = this.scene ? directionOf(this.scene.anchor(u, v, this.scratch).sub(this.eye)) : { az: 0, el: 0 };
        this.notice = { text: FAILED_LINE, direction: placePanel(direction, size, { clearDeg: 2.5 }), left: NOTICE_SECONDS };
      },
    );
  }

  private like(mark: Mark): void {
    void this.client.like(mark.id).then((likes) => {
      if (likes !== null) mark.likes = likes;
    });
  }

  private labelOf(mark: Mark): string {
    return markLabel(mark.kind, { own: this.ownIds.has(mark.id), likes: mark.likes, likesOn: FEATURE_LIKES });
  }

  private async load(plate: string): Promise<void> {
    const token = this.loadToken;
    const { marks, source } = await this.client.list(plate);
    if (token !== this.loadToken) return;
    // A mark can have settled while the list was on its way: keep it, and let
    // the service's own copy win where they both name the same one.
    this.all = [...new Map([...this.all, ...marks].map((m) => [m.id, m])).values()];
    this.listSource = source;
    this.redraw();
    this.events.onLoaded?.();
  }

  // --- Drawing ------------------------------------------------------------------

  /** Choose which marks to draw and build them. Called when the set of marks changes, not each frame. */
  private redraw(): void {
    const plate = this.plate;
    this.clearDrawn();
    if (!plate) return;
    const chosen = chooseVisible([...this.all, ...this.placing], this.ownIds, VISIBLE_MARKS);
    for (const mark of chosen) {
      const key = `${mark.kind}.${mark.colour}.${mark.emblem}`;
      let map = this.textures.get(key);
      if (!map) {
        map = markTexture(mark.kind, mark.colour, mark.emblem);
        this.textures.set(key, map);
      }
      const mesh = new Mesh(this.quad, new MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false }));
      const group = new Group();
      group.name = `mark-${mark.id}`;
      group.visible = false;
      group.add(mesh);
      this.root.add(group);
      this.drawn.push({ mark, group, mesh, direction: { az: 0, el: 0 } });
    }
    this.layoutKey = "";
  }

  private clearDrawn(): void {
    for (const d of this.drawn) {
      d.group.removeFromParent();
      d.mesh.material.dispose();
    }
    this.drawn = [];
    for (const pointer of this.pointers.values()) pointer.mark = -1;
    const inUse = new Set(this.all.concat(this.placing).map((m) => `${m.kind}.${m.colour}.${m.emblem}`));
    for (const [key, texture] of this.textures) {
      if (inUse.has(key)) continue;
      texture.dispose();
      this.textures.delete(key);
    }
  }

  /**
   * Pin every drawn mark to its point of the picture. A mark that would land
   * within two degrees of one already placed is moved out to two degrees, and
   * put back on the surface there. Done again only when the surface has moved.
   */
  private layout(force: boolean): void {
    const scene = this.scene;
    if (!scene || this.drawn.length === 0 || (this.appear <= 0 && !force)) return;
    const t = TUNABLES;
    const shape = scene.shape;
    const key = [scene.open, scene.lift, shape.coverageDeg, shape.near, shape.far, shape.D0, t.depthOnly, t.blurPx, t.markDeg, t.markApartDeg].join("|");
    if (key === this.layoutKey) return;
    this.layoutKey = key;

    const placed: Direction[] = [];
    const art = MARK_ART;
    for (const d of this.drawn) {
      const position = scene.anchor(d.mark.u, d.mark.v, d.group.position);
      const natural = directionOf(this.scratch.copy(position).sub(this.eye));
      const direction = nudgeApart(natural, placed, t.markApartDeg);
      if (direction !== natural) {
        const moved = scene.pick(this.eye, pointAt(direction, 1, this.scratch));
        if (moved) position.copy(moved.position);
      }
      d.direction = directionOf(this.scratch.copy(position).sub(this.eye));
      placed.push(d.direction);

      d.group.position.lerp(this.eye, NUDGE);
      d.group.scale.setScalar(d.group.position.distanceTo(this.eye));
      d.group.lookAt(this.eye);
      // The glyph sits on the point; the emblem hangs off to its right.
      const perDegree = spanAt(1, t.markDeg) / art.glyphPx;
      d.mesh.scale.set(art.width * perDegree, art.height * perDegree, 1);
      d.mesh.position.set((art.width / 2 - art.glyphX) * perDegree, -(art.height / 2 - art.glyphY) * perDegree, 0);
    }
  }

  /** A thin line from the edge of the plaque to the mark it names. */
  private drawLeader(to: Vector3): void {
    const panel = this.plaque.mesh;
    this.right.set(1, 0, 0).applyQuaternion(panel.quaternion);
    this.up.set(0, 1, 0).applyQuaternion(panel.quaternion);
    const offset = this.scratch.copy(to).sub(panel.position);
    const x = Math.min(this.plaque.width / 2, Math.max(-this.plaque.width / 2, offset.dot(this.right)));
    const y = Math.min(this.plaque.height / 2, Math.max(-this.plaque.height / 2, offset.dot(this.up)));
    const position = this.leader.geometry.getAttribute("position") as BufferAttribute;
    position.setXYZ(
      0,
      panel.position.x + this.right.x * x + this.up.x * y,
      panel.position.y + this.right.y * x + this.up.y * y,
      panel.position.z + this.right.z * x + this.up.z * y,
    );
    position.setXYZ(1, to.x, to.y, to.z);
    position.needsUpdate = true;
  }
}
