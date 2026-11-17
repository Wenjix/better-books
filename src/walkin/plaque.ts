import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
import { fontSpec } from "../book/fonts.js";
import { breakLines } from "../book/layout.js";
import { PAGE, SEAT } from "../config.js";
import type { Activatable } from "../experience/machine.js";
import { ribbonRest } from "../links/rest.js";
import { pointAt } from "../notes/placement.js";
import { PinchTarget } from "../platform/pinch.js";
import { slowPulse } from "../platform/pulse.js";
import { TUNABLES } from "../tunables.js";

/**
 * The plaque: a small dark label below the painting, like the one under a
 * frame in a gallery. It carries a few words and is one point-and-pinch
 * target. A pinch on it starts the plate's walk-in.
 *
 * While the clip plays the same place carries the caption instead, which
 * takes no pinch: it tells the reader that what they are watching is a
 * model's work, not the painter's.
 *
 * It hangs one row above where the ribbon rests, at the book's own distance,
 * for the reason the ribbon does: a hand is lower than the eye, and anything
 * out by the painting that looks just above the book is behind the book as
 * the hand sees it (see links/rest.ts). It appears once the clip has been
 * fetched, so a pinch never waits on the network, and steps back while a note
 * or the list of marks is open: one overlay at a time.
 */

const PIXELS_PER_EM = 64;
const MEASURE_EM = 15;
const PAD_X_EM = 0.9;
const PAD_Y_EM = 0.36;
const LEADING_EM = 1.16;
/** The gap between the plaque's lower edge and whatever is below it, degrees. */
const GAP_DEG = 2;

interface Face {
  mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  texture: CanvasTexture;
  canvas: HTMLCanvasElement;
  widthEm: number;
  heightEm: number;
  alpha: number;
}

export class Plaque implements Activatable {
  /** Add this under the stage: the plaque takes a pinch. */
  readonly root = new Group();

  private words: { label: string; caption: string } | null = null;
  private ready = false;
  private enabled = false;
  private sinceEnabled = 0;
  private quiet = false;
  private captioning = false;
  private hovered = false;
  private hover = 0;
  private time = 0;
  /** The top of whatever is below the plaque: degrees below straight ahead, and how far from the eye. */
  private floorDeg = 90;
  private distanceM = TUNABLES.noteDistanceM;

  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly label: Face;
  private readonly caption: Face;
  private readonly target: PinchTarget;

  constructor(onPinch: () => void) {
    this.root.name = "plaque";
    this.label = this.face("plaque-target", 24);
    this.caption = this.face("plaque-caption", 24);
    this.target = new PinchTarget(this.label.mesh, {
      onPinch,
      onHover: (hovered) => {
        this.hovered = hovered;
      },
      enabled: false,
    });
  }

  /** The words of the open plate's walk-in, or null if it has none or none is on offer. */
  setWords(words: { label: string; caption: string } | null): void {
    this.words = words;
    this.ready = false;
    this.captioning = false;
    if (!words) return;
    this.draw(this.label, words.label, true);
    this.draw(this.caption, words.caption, false);
  }

  /** Whether the clip is fetched and its first frame can be drawn. Until it is, the plaque stays away. */
  setReady(ready: boolean): void {
    this.ready = ready;
  }

  /** Put the plaque away while a note or the list of marks is open. */
  setQuiet(quiet: boolean): void {
    this.quiet = quiet;
  }

  /** While the clip plays, the plaque's place carries the caption. */
  showCaption(on: boolean): void {
    this.captioning = on;
  }

  /**
   * What the plaque rests above: how far below straight ahead its top is,
   * degrees, and how far from the eye, metres.
   */
  setFloor(floorDeg: number, distanceM: number): void {
    this.floorDeg = floorDeg;
    this.distanceM = distanceM;
  }

  /** The state machine: on while the plate is open and settled. */
  setEnabled(enabled: boolean): void {
    if (enabled && !this.enabled) this.sinceEnabled = 0;
    this.enabled = enabled;
    if (!enabled) this.target.setEnabled(false);
  }

  /** Whether the plaque is up and can be pinched. For checks. */
  get shown(): boolean {
    return this.target.isEnabled;
  }

  /** Whether the caption is up. For checks. */
  get captionShown(): boolean {
    return this.caption.alpha > 0.5;
  }

  /** Where the plaque hangs and how large it is. For checks. */
  get rest(): { dropDeg: number; distanceM: number; heightDeg: number; widthDeg: number } {
    return { ...this.place(this.label), heightDeg: 2 * this.halfDeg(this.label.heightEm), widthDeg: 2 * this.halfDeg(this.label.widthEm) };
  }

  /** Where the plaque's middle is, in world space. For checks. */
  get position(): Vector3 {
    return this.label.mesh.position.clone();
  }

  update(dt: number): void {
    this.time += dt;
    if (this.enabled) this.sinceEnabled += dt;
    // It waits as the rings do, so it does not compete with the plate's opening.
    const due = this.sinceEnabled >= TUNABLES.hotspotDelaySeconds;
    const offered = this.enabled && this.words !== null && this.ready && due && !this.quiet && !this.captioning;
    this.fade(this.label, offered, dt);
    this.fade(this.caption, this.captioning && this.words !== null, dt);
    const live = offered && this.label.alpha > 0.5;
    if (this.target.isEnabled !== live) this.target.setEnabled(live);

    this.hover += ((this.hovered ? 1 : 0) - this.hover) * (1 - Math.exp(-dt * 12));
    // What can be pinched says so: the plaque swells slowly, and a little more under a pointer.
    const swell = 0.8 + 0.2 * slowPulse(this.time);
    this.pose(this.label, this.label.alpha * Math.min(1, swell + 0.2 * this.hover), 1 + 0.035 * this.hover);
    this.pose(this.caption, this.caption.alpha * 0.92, 1);
  }

  private fade(face: Face, wanted: boolean, dt: number): void {
    face.alpha = Math.min(1, Math.max(0, face.alpha + (wanted ? dt / 0.8 : -dt * 4)));
    face.mesh.visible = face.alpha > 0;
  }

  private pose(face: Face, opacity: number, grow: number): void {
    if (!face.mesh.visible) return;
    face.mesh.material.opacity = opacity;
    const place = this.place(face);
    pointAt({ az: 0, el: -place.dropDeg }, place.distanceM, face.mesh.position).add(this.eye);
    face.mesh.lookAt(this.eye);
    // Type at the legibility floor for the distance it hangs at: the same size in the view at any distance.
    const em = PAGE.minEmPerMetre * place.distanceM;
    face.mesh.scale.set(face.widthEm * em * grow, face.heightEm * em * grow, 1);
  }

  /** Just above what is below it, and at the same distance. */
  private place(face: Face): { dropDeg: number; distanceM: number } {
    const rest = ribbonRest({
      lowestDeg: 90,
      bookTopDeg: this.floorDeg,
      bookDistanceM: this.distanceM,
      farDistanceM: this.distanceM,
      halfHeightDeg: this.halfDeg(face.heightEm),
      gapDeg: GAP_DEG,
    });
    return { dropDeg: rest.dropDeg, distanceM: rest.distanceM };
  }

  /** Half of a length given in ems, as an angle from the plaque's middle, degrees. The same at any distance. */
  private halfDeg(ems: number): number {
    return (Math.atan((ems * PAGE.minEmPerMetre) / 2) * 180) / Math.PI;
  }

  private face(name: string, renderOrder: number): Face {
    const canvas = document.createElement("canvas");
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const mesh = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    mesh.name = name;
    mesh.renderOrder = renderOrder;
    mesh.visible = false;
    this.root.add(mesh);
    return { mesh, texture, canvas, widthEm: 0, heightEm: 0, alpha: 0 };
  }

  /**
   * Paint one face. The label is a plaque: dark, with a thin pale rule round
   * it, in upright type. The caption is plainer, in italic, with no rule: it
   * is said, not offered.
   */
  private draw(face: Face, text: string, asPlaque: boolean): void {
    const px = PIXELS_PER_EM;
    const style = asPlaque ? "normal" : "italic";
    const ctx = face.canvas.getContext("2d")!;
    ctx.font = fontSpec(px, style);
    const lines = breakLines([text], MEASURE_EM * px, (words) => ctx.measureText(words).width);
    const widest = Math.max(...lines.map((line) => ctx.measureText(line.words.join(" ")).width));
    const widthEm = widest / px + 2 * PAD_X_EM;
    const heightEm = lines.length * LEADING_EM + 2 * PAD_Y_EM;

    face.canvas.width = Math.ceil(widthEm * px);
    face.canvas.height = Math.ceil(heightEm * px);
    const { width: w, height: h } = face.canvas;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = asPlaque ? "rgba(24, 19, 15, 0.94)" : "rgba(12, 10, 8, 0.72)";
    ctx.fillRect(0, 0, w, h);
    if (asPlaque) {
      const inset = px * 0.11;
      ctx.strokeStyle = "rgba(226, 190, 120, 0.8)";
      ctx.lineWidth = Math.max(2, px * 0.04);
      ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
    }
    ctx.font = fontSpec(px, style);
    ctx.fillStyle = "#f6ecd6";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    lines.forEach((line, i) => {
      ctx.fillText(line.words.join(" "), w / 2, (PAD_Y_EM + (i + 0.76) * LEADING_EM) * px);
    });
    // A canvas that changed size needs a fresh texture upload.
    face.texture.dispose();
    face.texture.needsUpdate = true;
    face.widthEm = widthEm;
    face.heightEm = heightEm;
  }
}
