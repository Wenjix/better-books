import { createSystem } from "@iwsdk/core";
import { MathUtils, Vector3 } from "three";
import { DESKTOP, PINCH, SEAT } from "../config.js";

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
  /** Debug only: moves the desktop eye off the seat, metres, to show parallax without a headset. */
  readonly headOffset = new Vector3();

  /** Where the view is easing to, if anywhere. A drag cancels it. */
  private aim: { yaw: number; pitch: number } | null = null;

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
        if (travel <= PINCH.screenSlopPx) return;
        drag.looking = true;
        this.aim = null;
        canvas.style.cursor = "grabbing";
      }
      // One screen-height of drag turns the view by one vertical field of view.
      const radiansPerPixel =
        MathUtils.degToRad(this.camera.getEffectiveFOV()) / Math.max(1, canvas.clientHeight);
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

  /** Turn the view gently to face something. The reader can still drag away at any time. */
  easeTo(yawDeg: number, pitchDeg: number): void {
    this.aim = { yaw: MathUtils.degToRad(yawDeg), pitch: MathUtils.degToRad(pitchDeg) };
  }

  /** True while a look-drag is in progress. */
  get isLooking(): boolean {
    return !!this.drag?.looking;
  }

  update(dt: number): void {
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

    // Preserve the horizontal framing of a 4:3 book view on narrower screens.
    const zoom = Math.min(1, this.camera.aspect / (4 / 3));
    if (this.camera.zoom !== zoom) {
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
    }

    if (this.aim) {
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * 2.2);
      this.yaw += (this.aim.yaw - this.yaw) * k;
      this.pitch += (this.aim.pitch - this.pitch) * k;
      if (Math.abs(this.aim.yaw - this.yaw) + Math.abs(this.aim.pitch - this.pitch) < 1e-4) this.aim = null;
    }

    this.camera.position.set(0, SEAT.eyeHeight, 0).add(this.headOffset);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }
}
