import { createSystem } from "@iwsdk/core";
import { MathUtils } from "three";
import { DESKTOP, SEAT } from "../config.js";

/**
 * Plain desktop mode: no headset, no simulator.
 *
 * The camera sits on the seat's eye point. Dragging with the mouse (or a
 * finger) turns the head; the scene follows the pointer, like turning a globe.
 * A press that does not move is left alone, so it reaches the scene as a pinch.
 *
 * While an XR session is running this system does nothing.
 */
export class DesktopLookSystem extends createSystem({}, {}) {
  /** Radians. Positive yaw looks left, positive pitch looks up. */
  yaw = 0;
  pitch = MathUtils.degToRad(DESKTOP.startPitchDeg);

  private drag: {
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    looking: boolean;
  } | null = null;
  private wasPresenting = false;

  init(): void {
    const canvas = this.renderer.domElement;
    canvas.style.touchAction = "none";
    canvas.style.display = "block";

    const onDown = (e: PointerEvent): void => {
      if (this.xrManager.isPresenting || e.button !== 0) return;
      this.drag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        looking: false,
      };
    };

    const onMove = (e: PointerEvent): void => {
      const drag = this.drag;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (!drag.looking) {
        const travel = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
        if (travel <= DESKTOP.dragSlopPx) return;
        drag.looking = true;
        canvas.style.cursor = "grabbing";
      }
      // One screen-height of drag turns the view by one vertical field of view.
      const radiansPerPixel =
        MathUtils.degToRad(DESKTOP.fov) / Math.max(1, canvas.clientHeight);
      const limit = MathUtils.degToRad(DESKTOP.pitchLimitDeg);
      this.yaw += (e.clientX - drag.lastX) * radiansPerPixel;
      this.pitch = MathUtils.clamp(
        this.pitch + (e.clientY - drag.lastY) * radiansPerPixel,
        -limit,
        limit,
      );
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
    };

    const onEnd = (e: PointerEvent): void => {
      if (this.drag?.pointerId !== e.pointerId) return;
      if (this.drag.looking) canvas.style.cursor = "";
      this.drag = null;
    };

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    this.cleanupFuncs.push(() => {
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
    });
  }

  /** True while a look-drag is in progress. */
  get isLooking(): boolean {
    return !!this.drag?.looking;
  }

  update(): void {
    if (this.xrManager.isPresenting) {
      this.wasPresenting = true;
      this.drag = null;
      return;
    }

    if (this.wasPresenting) {
      // The XR session rewrote the camera's projection. Put the desktop one back.
      this.wasPresenting = false;
      const camera = this.camera;
      camera.fov = DESKTOP.fov;
      camera.zoom = 1;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    }

    this.camera.position.set(0, SEAT.eyeHeight, 0);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }
}
