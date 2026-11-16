import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  Vector3,
} from "three";
import { fontSpec } from "../book/fonts.js";
import { breakLines } from "../book/layout.js";
import { PAGE, SEAT } from "../config.js";
import type { Note } from "../content/rules.js";
import type { Activatable } from "../experience/machine.js";
import { checkPanel } from "../dev/panelCheck.js";
import { PinchTarget } from "../platform/pinch.js";
import { ping } from "../platform/pulse.js";
import type { PlateScene } from "../relief/scene.js";
import { TUNABLES } from "../tunables.js";
import { type Direction, angleFromForward, directionOf, placePanel, pointAt, spanAt } from "./placement.js";

/**
 * The notes inside a plate: a few glowing rings on details of the painting,
 * and one small panel of text that opens when a ring is pinched.
 *
 * The state machine switches the whole thing on while the plate is open. The
 * rings then wait a few seconds before fading in, so they do not compete with
 * the reveal. Every ring is re-pinned to its point of the picture each frame,
 * so it stays on its detail while the plate opens or a tunable changes.
 *
 * A ring has to be found against any part of a painting, pale smoke as much
 * as dark earth. So it is a bright ring on a dark one, and until its note has
 * been read a second ring spreads out from it and fades, slowly, over and over.
 */

/** Rings ride this fraction of the way from the surface towards the eye, to sit clear of it. */
const NUDGE = 0.04;
/** The ring's quad is larger than the ring drawn on it, to leave room for its glow. */
const RING_QUAD = 1.9;
const PIXELS_PER_EM = 64;
const PAD_EM = 0.9;
const LEADING_EM = 1.3;

interface Hotspot {
  note: Note;
  group: Group;
  ring: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The ring that spreads out from this one and fades, until the note has been read. */
  ping: Mesh<PlaneGeometry, MeshBasicMaterial>;
  hit: Mesh<CircleGeometry, MeshBasicMaterial>;
  target: PinchTarget;
  visited: boolean;
  /** 1 when the ring is up, 0 while another overlay has put it away. */
  shown: number;
}

/** Which rings step back while something else is open: see experience/overlays.ts. */
export type RingsQuiet = "all" | "others" | "none";

/** A ring of `stroke` thickness (as a share of the texture) in pale gold, on a soft dark ring so it shows on pale paint too. */
function ringTexture(stroke: number, glow: boolean): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;
  const radius = size / (2 * RING_QUAD);
  if (glow) {
    const haze = ctx.createRadialGradient(c, c, radius * 0.5, c, c, c);
    haze.addColorStop(0, "rgba(255, 206, 130, 0)");
    haze.addColorStop(0.45, "rgba(255, 206, 130, 0.3)");
    haze.addColorStop(1, "rgba(255, 206, 130, 0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = size * 0.05;
  ctx.strokeStyle = "rgba(18, 12, 6, 0.7)";
  ctx.lineWidth = size * (stroke + 0.05);
  ctx.beginPath();
  ctx.arc(c, c, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 238, 204, 1)";
  ctx.lineWidth = size * stroke;
  ctx.beginPath();
  ctx.arc(c, c, radius, 0, Math.PI * 2);
  ctx.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export class Notes implements Activatable {
  /** Add this under the stage: the rings and the "anywhere" backstop take pinches. */
  readonly root = new Group();

  private scene: PlateScene | null = null;
  private hotspots: Hotspot[] = [];
  private enabled = false;
  private sinceEnabled = 0;
  private appear = 0;
  private time = 0;

  private openSpot: Hotspot | null = null;
  private openFor = 0;
  private panelAlpha = 0;
  private panelDirection: Direction = { az: 0, el: 0 };
  private panelWidth = 0;
  private panelHeight = 0;

  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly ringMap = ringTexture(0.085, true);
  private readonly pingMap = ringTexture(0.04, false);
  private quiet: RingsQuiet = "none";
  private readonly ringGeometry = new PlaneGeometry(1, 1);
  private readonly hitGeometry = new CircleGeometry(0.5, 24);
  private readonly panelCanvas = document.createElement("canvas");
  private readonly panelTexture = new CanvasTexture(this.panelCanvas);
  private readonly panel: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly leader: Line<BufferGeometry, LineBasicMaterial>;
  private readonly backstop: PinchTarget;
  private readonly scratch = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();

  constructor(private readonly events: { onOpen: (note: Note) => void; onClose: (switching: boolean) => void }) {
    this.root.name = "notes";

    this.panelTexture.colorSpace = SRGBColorSpace;
    this.panelTexture.anisotropy = 8;
    this.panel = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ map: this.panelTexture, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    this.panel.name = "note-panel";
    this.panel.renderOrder = 21;
    this.panel.visible = false;

    const points = new BufferGeometry();
    points.setAttribute("position", new BufferAttribute(new Float32Array(6), 3));
    this.leader = new Line(
      points,
      new LineBasicMaterial({ color: 0xe9dcc0, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    this.leader.renderOrder = 20;
    this.leader.frustumCulled = false;
    this.leader.visible = false;

    // "A pinch anywhere closes the note": a great unseen shell round the seat catches
    // any pinch that lands on nothing nearer. It is live only while a note is open.
    const shell = new Mesh(
      new SphereGeometry(40, 16, 12),
      new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: BackSide }),
    );
    shell.name = "note-backstop";
    shell.position.copy(this.eye);
    this.backstop = new PinchTarget(shell, { onPinch: () => this.closeNote(), enabled: false });

    this.root.add(shell, this.leader, this.panel);
  }

  /** The note that is open, if any. */
  get openNote(): Note | null {
    return this.openSpot?.note ?? null;
  }

  /** How far the open panel's centre is from straight ahead, degrees. For checks. */
  get panelAngle(): number {
    return angleFromForward(this.panelDirection);
  }

  /** Where each ring is right now, in world space. For checks. */
  ringPositions(): { id: string; position: Vector3 }[] {
    return this.hotspots.map((h) => ({ id: h.note.id, position: h.group.position.clone() }));
  }

  /** Pinch a ring from code. For the debug panel and checks. */
  pinch(id: string): void {
    const spot = this.hotspots.find((h) => h.note.id === id);
    if (spot) this.toggle(spot);
  }

  /** Switch to a plate's notes, or to none. The old rings are disposed. */
  setPlate(scene: PlateScene | null, notes: Note[]): void {
    this.closeNote();
    for (const spot of this.hotspots) {
      spot.target.dispose();
      spot.group.removeFromParent();
      spot.ring.material.dispose();
      spot.ping.material.dispose();
      spot.hit.material.dispose();
    }
    this.scene = scene;
    this.hotspots = scene
      ? notes.map((note) => {
          const ring = new Mesh(
            this.ringGeometry,
            new MeshBasicMaterial({ map: this.ringMap, transparent: true, opacity: 0, depthWrite: false }),
          );
          const spread = new Mesh(
            this.ringGeometry,
            new MeshBasicMaterial({ map: this.pingMap, transparent: true, opacity: 0, depthWrite: false }),
          );
          const hit = new Mesh(this.hitGeometry, new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
          hit.position.z = 0.0005;
          const group = new Group();
          group.name = `hotspot-${note.id}`;
          group.add(ring, spread, hit);
          group.visible = false;
          this.root.add(group);
          const spot: Hotspot = {
            note,
            group,
            ring,
            ping: spread,
            hit,
            visited: false,
            shown: 1,
            target: new PinchTarget(hit, { onPinch: () => this.toggle(spot), enabled: false }),
          };
          return spot;
        })
      : [];
  }

  /** The state machine: on while the plate is open and settled. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.sinceEnabled = 0;
    if (!enabled) {
      this.closeNote();
      for (const spot of this.hotspots) spot.target.setEnabled(false);
    }
  }

  /**
   * Put rings away while something else is open, and bring them back after:
   * every ring while the list of marks is up, every ring but the open note's
   * own while a note is. A ring that is put away takes no pinch.
   */
  setQuiet(quiet: RingsQuiet): void {
    this.quiet = quiet;
  }

  /** Which rings are up and can be pinched right now. For checks. */
  ringsShown(): { id: string; shown: boolean }[] {
    return this.hotspots.map((h) => ({ id: h.note.id, shown: h.target.isEnabled }));
  }

  /** `switching` is true when another note takes this one's place at once. */
  closeNote(switching = false): void {
    if (!this.openSpot) return;
    this.openSpot = null;
    this.backstop.setEnabled(false);
    this.events.onClose(switching);
  }

  update(dt: number): void {
    this.time += dt;
    const t = TUNABLES;
    const scene = this.scene;

    // Rings: wait, then fade in; fade out at once when switched off.
    if (this.enabled) this.sinceEnabled += dt;
    const showing = this.enabled && this.sinceEnabled >= t.hotspotDelaySeconds;
    this.appear = Math.min(1, Math.max(0, this.appear + (showing ? dt : -dt * 4)));

    if (scene) {
      const ringSize = spanAt(1, t.hotspotRingDeg) * RING_QUAD;
      const hitSize = spanAt(1, t.hotspotHitDeg);
      this.hotspots.forEach((spot, index) => {
        const { group } = spot;
        const open = spot === this.openSpot;
        // One overlay at a time: a ring steps back while the list of marks or another ring's note is open.
        const away = this.quiet === "all" || (this.quiet === "others" && !open);
        spot.shown = Math.min(1, Math.max(0, spot.shown + (away ? -dt : dt) / 0.2));
        const alpha = this.appear * spot.shown;
        const live = this.enabled && this.appear > 0.5 && !away;
        if (spot.target.isEnabled !== live) spot.target.setEnabled(live);
        group.visible = alpha > 0;
        if (!group.visible) return;
        // Pin the ring to its point of the picture, a little towards the eye.
        scene.anchor(spot.note.u, spot.note.v, group.position);
        group.position.lerp(this.eye, NUDGE);
        group.scale.setScalar(group.position.distanceTo(this.eye));
        group.lookAt(this.eye);
        spot.ring.scale.setScalar(ringSize);
        spot.hit.scale.setScalar(hitSize);
        spot.ring.material.opacity = alpha * (open ? 1 : spot.visited ? 0.4 : 0.95);
        // Until its note has been read, a second ring spreads out and fades. Each keeps its own time.
        const spread = ping(this.time + index * 0.9);
        spot.ping.visible = !spot.visited && !open;
        spot.ping.scale.setScalar(ringSize * spread.scale);
        spot.ping.material.opacity = alpha * spread.opacity * 0.9;
      });
    }

    // The panel: closes by itself, fades in and out, keeps its leader on the ring.
    if (this.openSpot) {
      this.openFor += dt;
      if (this.openFor >= t.noteSeconds) this.closeNote();
    }
    const target = this.openSpot ? 1 : 0;
    this.panelAlpha = Math.min(1, Math.max(0, this.panelAlpha + (target > this.panelAlpha ? dt : -dt) / 0.2));
    this.panel.visible = this.leader.visible = this.panelAlpha > 0;
    this.panel.material.opacity = this.panelAlpha;
    this.leader.material.opacity = this.panelAlpha * 0.7;
    if (this.openSpot) this.drawLeader(this.openSpot);
  }

  private toggle(spot: Hotspot): void {
    if (spot === this.openSpot) {
      this.closeNote();
      return;
    }
    // One note at a time: opening another closes the first, without letting
    // the held narration think it may go on between them.
    this.closeNote(true);
    spot.visited = true;
    this.openSpot = spot;
    this.openFor = 0;
    this.layoutPanel(spot);
    this.backstop.setEnabled(true);
    this.events.onOpen(spot.note);
  }

  /** Draw the note's text and hang the panel beside its ring, inside 20 degrees of straight ahead. */
  private layoutPanel(spot: Hotspot): void {
    const t = TUNABLES;
    const distance = t.noteDistanceM;
    // Type at the legibility floor for this distance.
    const em = PAGE.minEmPerMetre * distance;
    this.panelWidth = spanAt(distance, t.noteMaxWidthDeg);
    const measureEm = this.panelWidth / em - 2 * PAD_EM;

    const canvas = this.panelCanvas;
    const ctx = canvas.getContext("2d")!;
    ctx.font = fontSpec(PIXELS_PER_EM);
    const lines = breakLines([spot.note.text], measureEm * PIXELS_PER_EM, (text) => ctx.measureText(text).width);
    const heightEm = lines.length * LEADING_EM + 2 * PAD_EM;
    this.panelHeight = heightEm * em;

    canvas.width = Math.round((this.panelWidth / em) * PIXELS_PER_EM);
    canvas.height = Math.round(heightEm * PIXELS_PER_EM);
    const { width: w, height: h } = canvas;
    const r = 0.5 * PIXELS_PER_EM;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.roundRect(1.5, 1.5, w - 3, h - 3, r);
    ctx.fillStyle = "rgba(20, 15, 10, 0.94)";
    ctx.fill();
    ctx.strokeStyle = "rgba(233, 220, 192, 0.55)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.font = fontSpec(PIXELS_PER_EM);
    ctx.fillStyle = "#f1e7d0";
    ctx.textBaseline = "alphabetic";
    lines.forEach((line, i) => {
      ctx.fillText(line.words.join(" "), PAD_EM * PIXELS_PER_EM, (PAD_EM + (i + 0.78) * LEADING_EM) * PIXELS_PER_EM);
    });
    // A canvas that changed size needs a fresh texture upload.
    this.panelTexture.dispose();
    this.panelTexture.needsUpdate = true;

    const toDegrees = (size: number): number => (2 * Math.atan(size / (2 * distance)) * 180) / Math.PI;
    const ringDirection = directionOf(this.scratch.copy(spot.group.position).sub(this.eye));
    this.panelDirection = placePanel(ringDirection, {
      widthDeg: toDegrees(this.panelWidth),
      heightDeg: toDegrees(this.panelHeight),
    });
    pointAt(this.panelDirection, distance, this.panel.position).add(this.eye);
    checkPanel("note panel", this.panel.position);
    this.panel.scale.set(this.panelWidth, this.panelHeight, 1);
    this.panel.lookAt(this.eye);
  }

  /** A thin line from the edge of the panel to the ring it explains. */
  private drawLeader(spot: Hotspot): void {
    const ring = spot.group.position;
    this.right.set(1, 0, 0).applyQuaternion(this.panel.quaternion);
    this.up.set(0, 1, 0).applyQuaternion(this.panel.quaternion);
    const offset = this.scratch.copy(ring).sub(this.panel.position);
    const x = Math.min(this.panelWidth / 2, Math.max(-this.panelWidth / 2, offset.dot(this.right)));
    const y = Math.min(this.panelHeight / 2, Math.max(-this.panelHeight / 2, offset.dot(this.up)));
    const position = this.leader.geometry.getAttribute("position") as BufferAttribute;
    position.setXYZ(
      0,
      this.panel.position.x + this.right.x * x + this.up.x * y,
      this.panel.position.y + this.right.y * x + this.up.y * y,
      this.panel.position.z + this.right.z * x + this.up.z * y,
    );
    position.setXYZ(1, ring.x, ring.y, ring.z);
    position.needsUpdate = true;
  }
}
