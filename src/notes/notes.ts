import {
  CanvasTexture,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import { SEAT } from "../config.js";
import type { Note } from "../content/rules.js";
import type { Activatable } from "../experience/machine.js";
import { PinchTarget } from "../platform/pinch.js";
import { ping } from "../platform/pulse.js";
import type { PlateScene } from "../relief/scene.js";
import { TUNABLES } from "../tunables.js";
import { spanAt } from "./placement.js";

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
  /** Stage-anchored hotspots. ReaderControls presents the selected text. */
  readonly root = new Group();

  private scene: PlateScene | null = null;
  private hotspots: Hotspot[] = [];
  private enabled = false;
  private sinceEnabled = 0;
  private appear = 0;
  private time = 0;

  private openSpot: Hotspot | null = null;
  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly ringMap = ringTexture(0.085, true);
  private readonly pingMap = ringTexture(0.04, false);
  private quiet: RingsQuiet = "none";
  private readonly ringGeometry = new PlaneGeometry(1, 1);
  private readonly hitGeometry = new CircleGeometry(0.5, 24);
  constructor(private readonly events: { onOpen: (note: Note) => void; onClose: (switching: boolean) => void }) {
    this.root.name = "notes";

  }

  /** The note that is open, if any. */
  get openNote(): Note | null {
    return this.openSpot?.note ?? null;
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

    this.events.onOpen(spot.note);
  }

}
