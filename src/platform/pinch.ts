import type { PointerEvent as ScenePointerEvent } from "@pmndrs/pointer-events";
import { Object3D, Vector3 } from "three";
import { PINCH } from "../config.js";

/**
 * Point-and-pinch, the one interaction in the experience.
 *
 * A PinchTarget is a visible object that reports a "pinch" from any of:
 *   - a hand ray plus a pinch, or a controller ray plus the trigger (XR)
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
  source: PinchSource;
}

export interface PinchTargetOptions {
  onPinch: (info: PinchInfo) => void;
  onHover?: (hovered: boolean) => void;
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

export class PinchTarget {
  readonly object: Object3D;
  private readonly onPinch: (info: PinchInfo) => void;
  private readonly onHover?: (hovered: boolean) => void;
  private enabled = false;
  private hoverCount = 0;
  private pending: { pointerId: number; x: number; y: number } | null = null;

  constructor(object: Object3D, options: PinchTargetOptions) {
    this.object = object;
    this.onPinch = options.onPinch;
    this.onHover = options.onHover;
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
    this.object.pointerEvents = enabled ? "auto" : "none";
    if (!enabled) {
      this.pending = null;
      if (this.hoverCount > 0) {
        this.hoverCount = 0;
        countHover(-1);
        this.onHover?.(false);
      }
    }
  }

  dispose(): void {
    this.setEnabled(false);
    const o = this.object;
    o.removeEventListener("pointerenter", this.handleEnter);
    o.removeEventListener("pointerleave", this.handleLeave);
    o.removeEventListener("pointerdown", this.handleDown);
    o.removeEventListener("pointerup", this.handleUp);
    o.removeEventListener("pointercancel", this.handleCancel);
  }

  private live(): boolean {
    return this.enabled && isShown(this.object);
  }

  private fire(e: ScenePointerEvent, source: PinchSource): void {
    const info = { point: e.point.clone(), source };
    for (const listener of pinchListeners) listener(info);
    this.onPinch(info);
  }

  private handleEnter = (): void => {
    if (!this.live()) return;
    this.hoverCount += 1;
    if (this.hoverCount === 1) {
      countHover(1);
      this.onHover?.(true);
    }
  };

  private handleLeave = (e: ScenePointerEvent): void => {
    if (this.pending?.pointerId === e.pointerId) this.pending = null;
    if (this.hoverCount === 0) return;
    this.hoverCount -= 1;
    if (this.hoverCount === 0) {
      countHover(-1);
      this.onHover?.(false);
    }
  };

  private handleDown = (e: ScenePointerEvent): void => {
    if (!this.live() || e.button !== 0) return;
    if (isScreenPointer(e)) {
      this.pending = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    this.fire(e, "xr");
  };

  private handleUp = (e: ScenePointerEvent): void => {
    const pending = this.pending;
    if (!pending || pending.pointerId !== e.pointerId) return;
    this.pending = null;
    if (!this.live() || e.button !== 0) return;
    const travel = Math.hypot(e.clientX - pending.x, e.clientY - pending.y);
    if (travel <= PINCH.screenSlopPx) this.fire(e, "screen");
  };

  private handleCancel = (e: ScenePointerEvent): void => {
    if (this.pending?.pointerId === e.pointerId) this.pending = null;
  };
}
