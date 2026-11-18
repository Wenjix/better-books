import {
  BackSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
  Vector3,
  BufferGeometry,
  Line,
  LineBasicMaterial,
} from "three";
import { SEAT } from "../config.js";
import { PinchTarget, type PinchInfo } from "../platform/pinch.js";
import type { PlateScene } from "../relief/scene.js";
import { profiles } from "../social/fixtures.js";
import type { DemoMark } from "../social/store.js";
import type { Sheet } from "./sheet.js";

const eye = new Vector3(0, SEAT.eyeHeight, 0);

/** The surface uses the same depth-refined ray projection as the public mark layer. */
export class PaintingPins {
  readonly root = new Group();
  readonly surface: PinchTarget;
  private scene: PlateScene | null = null;
  private readonly cursor = new Mesh(
    new RingGeometry(0.024, 0.032, 32),
    new MeshBasicMaterial({ color: 0xffe2a5, depthTest: false }),
  );
  private readonly leaders: Line<BufferGeometry, LineBasicMaterial>[] = [];
  private draft: { u: number; v: number } | null = null;
  private pointing = -1;

  constructor(select: (u: number, v: number) => void) {
    const shell = new Mesh(new SphereGeometry(48, 16, 12), new MeshBasicMaterial({ visible: false, side: BackSide }));
    shell.position.copy(eye);
    shell.name = "Choose painting spot";
    const hit = (p: PinchInfo) => this.scene?.pick(p.ray.origin, p.ray.direction);
    this.surface = new PinchTarget(shell, {
      enabled: false,
      handCursor: false,
      canSelect: (p) => !!hit(p),
      onMove: (p) => {
        const at = hit(p);
        this.pointing = p.pointerId;
        this.showCursor(at?.position);
      },
      onLeave: (id) => {
        if (this.pointing === id && !this.draft) this.showCursor();
      },
      onPinch: (p) => {
        const at = hit(p);
        if (at) select(at.u, at.v);
      },
    });
    this.cursor.pointerEvents = "none";
    this.cursor.renderOrder = 31;
    this.cursor.visible = false;
    this.root.add(shell, this.cursor);
  }
  private showCursor(p?: Vector3): void {
    this.cursor.visible = !!p;
    if (!p) return;
    this.cursor.position.copy(p).lerp(eye, 0.012);
    this.cursor.scale.setScalar(p.distanceTo(eye));
    this.cursor.lookAt(eye);
  }
  update(scene: PlateScene | null, placing: boolean, draft: { u: number; v: number } | null): void {
    this.scene = scene;
    this.draft = draft;
    this.surface.setEnabled(placing);
    this.showCursor(scene && draft ? scene.anchor(draft.u, draft.v) : undefined);
    for (const line of this.leaders) {
      line.removeFromParent();
      line.geometry.dispose();
      line.material.dispose();
    }
    this.leaders.length = 0;
  }
  draw(sheet: Sheet, marks: DemoMark[], select: (mark: DemoMark) => void): void {
    if (!this.scene) return;
    const occupied: Vector3[] = [];
    for (const mark of marks) {
      const profile = profiles[mark.actor];
      const anchor = this.scene.anchor(mark.u, mark.v);
      const at = anchor.clone().lerp(eye, 0.025);
      const distance = at.distanceTo(eye);
      const direction = at.clone().sub(eye).normalize();
      // Preserve the true anchor; separate coincident badges in angular space.
      while (occupied.some((p) => p.angleTo(direction) < 0.145)) {
        direction.y += 0.15;
        direction.normalize();
        if (direction.y > 0.95) break;
      }
      occupied.push(direction.clone());
      at.copy(eye).addScaledVector(direction, distance);
      const pin = sheet.tile(
        { label: profile.name.split(" ")[0], portrait: profile.portrait, run: () => select(mark) },
        0,
        0,
        0.19,
        0.11,
      );
      this.root.add(pin);
      pin.renderOrder = 30;
      pin.pointerEventsOrder = 1;
      pin.name = "Mark · " + mark.id;
      pin.position.copy(at);
      pin.scale.setScalar(distance / 1.4);
      pin.lookAt(eye);
      // The sheet hover scales are local to its flat buttons. Pin geometry uses
      // world size, so bake the distance into the geometry before hovering.
      pin.geometry.scale(pin.scale.x, pin.scale.y, 1);
      pin.scale.setScalar(1);
      const line = new Line(
        new BufferGeometry().setFromPoints([anchor, at]),
        new LineBasicMaterial({ color: 0xe4d7bc, depthTest: false }),
      );
      line.pointerEvents = "none";
      line.renderOrder = 29;
      this.leaders.push(line);
      this.root.add(line);
    }
  }
}
