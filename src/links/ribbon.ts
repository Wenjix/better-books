import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
import { fontSpec } from "../book/fonts.js";
import { breakLines } from "../book/layout.js";
import { PAGE, SEAT } from "../config.js";
import type { PlateLink } from "../content/rules.js";
import { checkPanel } from "../dev/panelCheck.js";
import type { Activatable } from "../experience/machine.js";
import { angleFromForward, pointAt } from "../notes/placement.js";
import { PinchTarget } from "../platform/pinch.js";
import { TUNABLES } from "../tunables.js";

/**
 * The ribbon: one strip of cloth, low in the view, that leads from the open
 * plate to another painting of the same day. It carries one short line and is
 * one point-and-pinch target.
 *
 * It waits. It appears half a minute after the plate has opened, or as soon
 * as the reader has left a mark, and only once the plate it leads to has been
 * fetched and decoded, so following it never waits on the network.
 */

const PIXELS_PER_EM = 64;
const MEASURE_EM = 11;
const PAD_X_EM = 1.1;
const PAD_Y_EM = 0.62;
const TAIL_EM = 0.9;
const LEADING_EM = 1.3;
/** Nothing the reader must read or pinch sits farther than this from straight ahead, degrees. */
const MAX_DEG = 20;

export class Ribbon implements Activatable {
  /** Add this under the stage: the ribbon takes a pinch. */
  readonly root = new Group();

  private link: PlateLink | null = null;
  private ready = false;
  private enabled = false;
  private sinceOpen = 0;
  private marked = false;
  private alpha = 0;
  private hovered = false;
  private hover = 0;
  private width = 0;
  private height = 0;

  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly canvas = document.createElement("canvas");
  private readonly texture = new CanvasTexture(this.canvas);
  private readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly target: PinchTarget;

  constructor(onFollow: (link: PlateLink) => void) {
    this.root.name = "ribbon";
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.mesh = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ map: this.texture, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    this.mesh.name = "ribbon-target";
    this.mesh.renderOrder = 23;
    this.mesh.visible = false;
    this.root.add(this.mesh);
    this.target = new PinchTarget(this.mesh, {
      onPinch: () => {
        if (this.link) onFollow(this.link);
      },
      onHover: (hovered) => {
        this.hovered = hovered;
      },
      enabled: false,
    });
  }

  /** The link out of the plate that is loaded, or null for none. */
  setLink(link: PlateLink | null): void {
    this.link = link;
    this.ready = false;
    this.marked = false;
    this.sinceOpen = 0;
    if (link) this.draw(link.label);
  }

  /** Whether the plate the ribbon leads to is fetched and decoded. Until it is, the ribbon stays away. */
  setReady(ready: boolean): void {
    this.ready = ready;
  }

  /** The reader has left a mark in this plate: the ribbon need not wait any longer. */
  noteMark(): void {
    this.marked = true;
  }

  /** The state machine: on while the plate is open and settled. The wait starts again each time. */
  setEnabled(enabled: boolean): void {
    if (enabled && !this.enabled) this.sinceOpen = 0;
    this.enabled = enabled;
    if (!enabled) this.target.setEnabled(false);
  }

  /** Whether the ribbon is up and can be pinched. For checks. */
  get shown(): boolean {
    return this.target.isEnabled;
  }

  /** How far the ribbon's farthest corner is from straight ahead, degrees. For checks. */
  get reach(): number {
    return this.cornerAngle(this.drop());
  }

  /** Where the ribbon's middle is, in world space. For checks. */
  get position(): Vector3 {
    return this.mesh.position.clone();
  }

  update(dt: number): void {
    if (this.enabled) this.sinceOpen += dt;
    const due = this.marked || this.sinceOpen >= TUNABLES.ribbonSeconds;
    const wanted = this.enabled && this.link !== null && this.ready && due;
    this.alpha = Math.min(1, Math.max(0, this.alpha + (wanted ? dt / 0.8 : -dt * 4)));
    this.mesh.visible = this.alpha > 0;
    const live = wanted && this.alpha > 0.5;
    if (this.target.isEnabled !== live) this.target.setEnabled(live);
    if (!this.mesh.visible) return;

    this.hover += ((this.hovered ? 1 : 0) - this.hover) * (1 - Math.exp(-dt * 12));
    this.mesh.material.opacity = this.alpha * (0.88 + 0.12 * this.hover);
    const distance = TUNABLES.noteDistanceM;
    pointAt({ az: 0, el: -this.drop() }, distance, this.mesh.position).add(this.eye);
    this.mesh.lookAt(this.eye);
    checkPanel("ribbon", this.mesh.position);
    const grow = 1 + 0.035 * this.hover;
    this.mesh.scale.set(this.width * grow, this.height * grow, 1);
  }

  /** How far below straight ahead the ribbon hangs: the tunable, pulled up until every corner is in view. */
  private drop(): number {
    let drop = TUNABLES.ribbonDropDeg;
    while (drop > 0 && this.cornerAngle(drop) > MAX_DEG) drop -= 0.25;
    return drop;
  }

  private cornerAngle(drop: number): number {
    const distance = TUNABLES.noteDistanceM;
    const degrees = (size: number): number => (Math.atan(size / (2 * distance)) * 180) / Math.PI;
    return angleFromForward({ az: degrees(this.width), el: -(drop + degrees(this.height)) });
  }

  /** Paint the strip: dark red cloth with a forked end each side, and the line in pale type. */
  private draw(label: string): void {
    const px = PIXELS_PER_EM;
    const ctx = this.canvas.getContext("2d")!;
    ctx.font = fontSpec(px, "italic");
    const lines = breakLines([label], MEASURE_EM * px, (text) => ctx.measureText(text).width);
    const widest = Math.max(...lines.map((line) => ctx.measureText(line.words.join(" ")).width));
    const widthEm = widest / px + 2 * (PAD_X_EM + TAIL_EM);
    const heightEm = lines.length * LEADING_EM + 2 * PAD_Y_EM;

    this.canvas.width = Math.ceil(widthEm * px);
    this.canvas.height = Math.ceil(heightEm * px);
    const { width: w, height: h } = this.canvas;
    const tail = TAIL_EM * px;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w - tail, h / 2);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.lineTo(tail, h / 2);
    ctx.closePath();
    const cloth = ctx.createLinearGradient(0, 0, 0, h);
    cloth.addColorStop(0, "rgba(124, 36, 28, 0.96)");
    cloth.addColorStop(1, "rgba(88, 22, 18, 0.96)");
    ctx.fillStyle = cloth;
    ctx.fill();
    ctx.strokeStyle = "rgba(226, 190, 120, 0.7)";
    ctx.lineWidth = Math.max(2, px * 0.045);
    ctx.stroke();

    ctx.font = fontSpec(px, "italic");
    ctx.fillStyle = "#f6ecd6";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    lines.forEach((line, i) => {
      ctx.fillText(line.words.join(" "), w / 2, (PAD_Y_EM + (i + 0.76) * LEADING_EM) * px);
    });
    // A canvas that changed size needs a fresh texture upload.
    this.texture.dispose();
    this.texture.needsUpdate = true;

    // Type at the legibility floor for the distance the ribbon hangs at.
    const em = PAGE.minEmPerMetre * TUNABLES.noteDistanceM;
    this.width = widthEm * em;
    this.height = heightEm * em;
  }
}
