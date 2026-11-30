import {
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Object3D,
  Vector2,
  Vector3,
  BufferGeometry,
  Line,
  LineBasicMaterial,
} from "three";
import { SEAT } from "../config.js";
import { PinchTarget } from "../platform/pinch.js";
import type { PlateScene } from "../relief/scene.js";
import type { DemoMark } from "../social/store.js";
import { DISTANCE, type Sheet } from "./sheet.js";
import { commentLayout } from "./commentLayout.js";
import { clearFriendsRail, paintingPortrait } from "./galleryPortraits.js";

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
  private mode: "off" | "place" | "tools" = "off";

  constructor(select: (u: number, v: number) => void, toggleTools: () => void) {
    const paint = new Object3D();
    paint.name = "Choose painting spot";
    paint.pointerEventsOrder = -2;
    // Give the SDK cursor, desktop cursor and saved mark the same painted point.
    paint.raycast = ({ ray, near, far }, hits) => {
      const hit = this.scene?.pick(ray.origin, ray.direction);
      if (!hit) return;
      const distance = ray.origin.distanceTo(hit.position);
      if (distance < near || distance > far) return;
      hits.push({ object: paint, distance, point: hit.position, uv: new Vector2(hit.u, 1 - hit.v) });
    };
    this.surface = new PinchTarget(paint, {
      enabled: false,
      handCursor: false,
      onMove: (p) => {
        // Each tracked hand already has its own SDK cursor at this intersection.
        if (this.mode !== "place" || p.source !== "screen") return;
        this.pointing = p.pointerId;
        this.showCursor(p.point);
      },
      onLeave: (id) => {
        if (this.pointing === id && !this.draft) this.showCursor();
      },
      onPinch: (p) => {
        if (!p.uv) return;
        if (this.mode === "place") select(p.uv.x, 1 - p.uv.y);
        else if (this.mode === "tools") toggleTools();
      },
    });
    this.cursor.pointerEvents = "none";
    this.cursor.renderOrder = 31;
    this.cursor.visible = false;
    this.root.add(paint, this.cursor);
  }
  private showCursor(p?: Vector3): void {
    this.cursor.visible = !!p;
    if (!p) return;
    this.cursor.position.copy(p).lerp(eye, 0.012);
    this.cursor.scale.setScalar(p.distanceTo(eye));
    this.cursor.lookAt(eye);
  }
  update(scene: PlateScene | null, mode: "off" | "place" | "tools", draft: { u: number; v: number } | null): void {
    this.scene = scene;
    this.draft = draft;
    this.mode = mode;
    this.surface.object.name = mode === "tools" ? "Unmarked painting" : "Choose painting spot";
    this.surface.setEnabled(!!scene && mode !== "off");
    this.showCursor(scene && draft ? scene.anchor(draft.u, draft.v) : undefined);
    for (const line of this.leaders) {
      line.removeFromParent();
      line.geometry.dispose();
      line.material.dispose();
    }
    this.leaders.length = 0;
  }
  private connect(from: Vector3, to: Vector3): void {
    const line = new Line(
      new BufferGeometry().setFromPoints([from, to]),
      new LineBasicMaterial({ color: 0xe9d09d, depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 }),
    );
    line.pointerEvents = "none";
    line.renderOrder = 29;
    this.leaders.push(line);
    this.root.add(line);
  }
  draw(sheet: Sheet, marks: DemoMark[], selected: string, places: boolean, hasFilm: boolean, select: (mark: DemoMark) => void) {
    if (!this.scene) return;
    let card: ReturnType<typeof commentLayout> | undefined;
    const occupied: Vector3[] = [];
    for (const mark of marks) {
      const anchor = this.scene.anchor(mark.u, mark.v);
      const at = anchor.clone().lerp(eye, 0.025);
      clearFriendsRail(at, places, hasFilm);
      const distance = at.distanceTo(eye);
      const direction = at.clone().sub(eye).normalize();
      if (mark.id === selected) {
        card = commentLayout(at);
        at.copy(card.badge);
        direction.copy(at).sub(eye).normalize();
        this.connect(at, card.edge);
      } else {
        // Separate coincident faces along the viewing sphere. Their leaders
        // retain the actual depth-refined spots.
        if (occupied.some((p) => p.angleTo(direction) < 0.1)) {
          const original = direction.clone();
          const right = new Vector3(-original.z, 0, original.x).normalize();
          const up = right.clone().cross(original).normalize();
          // Try a ring of neighbours before going farther from the detail.
          // The named location buttons also distinguish completely coincident spots.
          for (let i = 0; i < 16; i++) {
            const angle = i * Math.PI / 4, radius = i < 8 ? 0.14 : 0.27;
            direction.copy(original).addScaledVector(up, radius * Math.cos(angle))
              .addScaledVector(right, radius * Math.sin(angle)).normalize();
            if (occupied.every((p) => p.angleTo(direction) >= 0.1)) break;
          }
        }
        at.copy(eye).addScaledVector(direction, distance);
      }
      occupied.push(direction.clone());
      const pin = paintingPortrait(sheet, this.root, mark.actor, mark.id === selected, () => select(mark));
      pin.renderOrder = 30;
      pin.pointerEventsOrder = 1;
      pin.name = "Mark · " + mark.id;
      pin.position.copy(at);
      pin.scale.setScalar(at.distanceTo(eye) / DISTANCE);
      pin.lookAt(eye);
      if (direction.angleTo(anchor.clone().sub(eye)) > 0.001) this.connect(anchor, at);
    }
    return card;
  }
}
