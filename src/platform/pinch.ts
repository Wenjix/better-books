import type { PointerEvent as ScenePointerEvent } from "@pmndrs/pointer-events";
import { Object3D, Vector3 } from "three";
import { acceptRay } from "./handInput.js";
import { PINCH } from "../config.js";

/**
 * Aim and pinch, the one selection gesture in the experience.
 *
 * A PinchTarget is a visible object that reports a "pinch" from any of:
 *   - a tracked eye or hand ray plus a pinch, or the controller trigger (XR)
 *   - a mouse click or a touch tap (desktop browser, phone)
 *
 * We do not use the pointer library's `click` event. It only fires when the
 * release comes within 300 ms of the press, and a deliberate hand pinch is
 * often slower than that.
 *
 *   - XR rays fire on pinch start. There is no time limit and the ray cannot
 *     wander off the target between press and release.
 *   - Screen pointers fire on release, and only if the pointer stayed within a
 *     few pixels, because a longer press-and-move is a look-drag.
 *
 * The object must sit under the stage root (see stage.ts).
 */

export type PinchSource = "xr" | "screen";

export interface PinchInfo {
  /** World-space point on the target that was hit. */
  point: Vector3;
  /** Image or mesh coordinates supplied by the target's own raycast. */
  uv?: { x: number; y: number };
  /** The active eye, hand, controller or screen ray in world space. */
  ray: { origin: Vector3; direction: Vector3 };
  source: PinchSource;
  /** Identifies the pointer that produced this interaction. */
  pointerId: number;
}

export interface PinchTargetOptions {
  onPinch: (info: PinchInfo) => void;
  canSelect?: (info: PinchInfo) => boolean;
  onHover?: (hovered: boolean) => void;
  /** Called as a pointer moves across the target, for a cursor that follows it. */
  onMove?: (info: PinchInfo) => void;
  /** Called when one pointer leaves the target. */
  onLeave?: (pointerId: number) => void;
  /** False for a target that fills the view: the mouse pointer does not turn into a hand over it. */
  handCursor?: boolean;
  /** Defaults to true. */
  enabled?: boolean;
}

function isScreenPointer(e: ScenePointerEvent): boolean {
  return e.pointerType.startsWith("screen-");
}

const pinchListeners = new Set<(info: PinchInfo) => void>();

/** Hear about every pinch on any target: for the pinch sound, and to start audio on a gesture. */
export function onAnyPinch(listener: (info: PinchInfo) => void): () => void {
  pinchListeners.add(listener);
  return () => pinchListeners.delete(listener);
}

/** On a desktop, the mouse pointer turns into a hand over anything that can be pinched. */
let hoveredTargets = 0;
function countHover(change: 1 | -1): void {
  hoveredTargets = Math.max(0, hoveredTargets + change);
  if (typeof document !== "undefined") {
    document.body.style.cursor = hoveredTargets > 0 ? "pointer" : "";
  }
}

function isShown(object: Object3D): boolean {
  for (let o: Object3D | null = object; o; o = o.parent) {
    if (!o.visible) return false;
  }
  return true;
}

// Pointer-events inherits opt-in from individual hit meshes. Apply scope to
// raycasting as well as callbacks so a suspended object cannot occlude a panel.
const targets = new Set<PinchTarget>();
let generation = 0;
let scope: (object: Object3D) => boolean = () => true;
export function setPinchScope(allowed: typeof scope): void {
  generation++;
  scope = allowed;
  for (const target of targets) target.refreshScope();
}

export class PinchTarget {
  readonly object: Object3D;
  private readonly onPinch: (info: PinchInfo) => void;
  private readonly onHover?: (hovered: boolean) => void;
  private readonly onMove?: (info: PinchInfo) => void;
  private readonly onLeave?: (pointerId: number) => void;
  private readonly canSelect?: (info: PinchInfo) => boolean;
  private readonly handCursor: boolean;
  private enabled = false;
  private hovering = new Set<number>();
  private pending: { generation:number; pointerId: number; x: number; y: number } | null = null;

  constructor(object: Object3D, options: PinchTargetOptions) {
    this.object = object;
    targets.add(this);
    this.onPinch = options.onPinch;
    this.canSelect = options.canSelect;
    this.onHover = options.onHover;
    this.onMove = options.onMove;
    this.onLeave = options.onLeave;
    this.handCursor = options.handCursor ?? true;
    object.addEventListener("pointermove", this.handleMove);
    object.addEventListener("pointerenter", this.handleEnter);
    object.addEventListener("pointerleave", this.handleLeave);
    object.addEventListener("pointerdown", this.handleDown);
    object.addEventListener("pointerup", this.handleUp);
    object.addEventListener("pointercancel", this.handleCancel);
    this.setEnabled(options.enabled ?? true);
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** A disabled target is invisible to every pointer. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.refreshScope();
  }

  refreshScope(): void {
    const enabled = this.enabled && scope(this.object);
    this.object.pointerEvents = enabled ? "auto" : "none";
    if (!enabled) {
      this.pending = null;
      if (this.hovering.size) {
        this.hovering.clear();
        if (this.handCursor) countHover(-1);
        this.onHover?.(false);
      }
    }
  }

  dispose(): void {
    targets.delete(this);
    this.setEnabled(false);
    const o = this.object;
    o.removeEventListener("pointermove", this.handleMove);
    o.removeEventListener("pointerenter", this.handleEnter);
    o.removeEventListener("pointerleave", this.handleLeave);
    o.removeEventListener("pointerdown", this.handleDown);
    o.removeEventListener("pointerup", this.handleUp);
    o.removeEventListener("pointercancel", this.handleCancel);
  }

  private live(): boolean {
    return this.enabled && scope(this.object) && isShown(this.object);
  }

  private describe(e: ScenePointerEvent): PinchInfo {
    // The event's own `ray` is right for a hand or controller but not for the
    // mouse: there the library leaves its direction pointing straight down -Z.
    // The ray's origin is right in both cases, and the point that was hit lies
    // on the ray, so the direction is taken from those two.
    const origin = e.ray.origin.clone();
    return {
      point: e.point.clone(),
      uv: e.uv,
      ray: { origin, direction: e.point.clone().sub(origin).normalize() },
      source: isScreenPointer(e) ? "screen" : "xr",
      pointerId: e.pointerId,
    };
  }

  private fire(e: ScenePointerEvent): void {
    const info = this.describe(e);
    if (this.canSelect && !this.canSelect(info)) return;
    if (info.source === "xr" && !acceptRay()) return;
    for (const listener of pinchListeners) listener(info);
    this.onPinch(info);
  }

  private handleMove = (e: ScenePointerEvent): void => {
    const down = this.pending;
    if (down?.pointerId === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > PINCH.screenSlopPx)
      this.pending = null;
    if (this.onMove && this.live()) this.onMove(this.describe(e));
  };

  private handleEnter = (e: ScenePointerEvent): void => {
    if (!this.live() || this.hovering.has(e.pointerId)) return;
    this.hovering.add(e.pointerId);
    if (this.hovering.size === 1) {
      if (this.handCursor) countHover(1);
      this.onHover?.(true);
    }
  };

  private handleLeave = (e: ScenePointerEvent): void => {
    if (this.pending?.pointerId === e.pointerId) this.pending = null;
    this.onLeave?.(e.pointerId);
    if (this.hovering.delete(e.pointerId) && this.hovering.size === 0) {
      if (this.handCursor) countHover(-1);
      this.onHover?.(false);
    }
  };

  private handleDown = (e: ScenePointerEvent): void => {
    if (!this.live() || e.button !== 0) return;
    if (isScreenPointer(e)) {
      this.pending = { generation, pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    this.fire(e);
  };

  private handleUp = (e: ScenePointerEvent): void => {
    const pending = this.pending;
    if (!pending || pending.pointerId !== e.pointerId) return;
    this.pending = null;
    if (!this.live() || pending.generation !== generation || e.button !== 0) return;
    const travel = Math.hypot(e.clientX - pending.x, e.clientY - pending.y);
    if (travel <= PINCH.screenSlopPx) this.fire(e);
  };

  private handleCancel = (e: ScenePointerEvent): void => {
    if (this.pending?.pointerId === e.pointerId) this.pending = null;
  };
}
