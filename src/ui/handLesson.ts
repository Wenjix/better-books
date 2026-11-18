import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { SEAT } from "../config.js";

/** A side view of the pinching fingers, shared by the printed cue and animated help. */
export function tracePinch(c: CanvasRenderingContext2D, pinch: number): void {
  c.beginPath();
  c.moveTo(26, 153);
  c.lineTo(37, 122);
  c.bezierCurveTo(46, 101, 47, 82, 58, 79);
  c.bezierCurveTo(64, 72, 69, 74, 72, 78);
  c.bezierCurveTo(78, 69, 85, 72, 86, 76);
  c.bezierCurveTo(92, 60, 98, 49, 110, 50);
  c.bezierCurveTo(121, 52, 128, 65, 120, 73);
  c.bezierCurveTo(115, 77, 109, 72, 107, 66);
  c.lineTo(96, 94);
  const y = 110 - 34 * pinch;
  c.bezierCurveTo(100, 111, 111, y + 8, 116, y);
  c.bezierCurveTo(126, y - 11, 137, y - 5, 132, y + 7);
  c.bezierCurveTo(126, 132, 102, 140, 83, 153);
  c.lineTo(69, 173);
  c.closePath();
}

/** A local side view of the two pinching fingers. The ray stays put as
 * the thumb meets the index finger and opens again. No gesture classifier. */
export class HandLesson {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly ctx: CanvasRenderingContext2D;
  private frame = -1;
  private elapsed = 0;
  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    this.ctx = canvas.getContext("2d")!;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    this.mesh = new Mesh(
      new PlaneGeometry(0.14, 0.14),
      new MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }),
    );
    this.mesh.pointerEvents = "none";
    this.mesh.position.set(0, SEAT.eyeHeight - 0.17, -1.4);
    this.mesh.renderOrder = 51;
    this.mesh.visible = false;
  }
  update(visible: boolean, dt: number): void {
    this.mesh.visible = visible;
    if (!visible) {
      this.elapsed = 0;
      return;
    }
    this.elapsed += dt;
    const frame = Math.floor(this.elapsed * 14) % 42;
    if (frame === this.frame) return;
    this.frame = frame;
    const pinch = Math.min(1, Math.max(0, (frame - 8) / 8), Math.max(0, (35 - frame) / 8));
    const c = this.ctx;
    c.clearRect(0, 0, 192, 192);
    c.lineWidth = 4;
    c.strokeStyle = "#9bd4ff";
    c.beginPath();
    c.moveTo(114, 73);
    c.lineTo(168, 26);
    c.stroke();
    c.beginPath();
    c.arc(171, 23, 9, 0, Math.PI * 2);
    c.stroke();
    tracePinch(c, pinch);
    c.fillStyle = "#e8bd99";
    c.fill();
    c.strokeStyle = "#423c40";
    c.stroke();
    if (pinch === 1) {
      c.beginPath();
      c.arc(119, 75, 11, 0, Math.PI * 2);
      c.strokeStyle = "#fff5bc";
      c.stroke();
    }
    this.mesh.material.map!.needsUpdate = true;
  }
}
