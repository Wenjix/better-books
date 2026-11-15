import { createSystem } from "@iwsdk/core";
import { Euler, Quaternion, Vector3 } from "three";
import { SEAT } from "../config.js";
import { horizontalDrift } from "./drift.js";

const UP = new Vector3(0, 1, 0);

/**
 * Keeps the viewer on the seat.
 *
 * The world is authored around one eye point, (0, SEAT.eyeHeight, 0), facing
 * -Z. When an XR session starts, the player rig is moved once so that the
 * headset's position and heading land exactly there, whatever the reference
 * space origin happens to be. Pitch and roll are left alone.
 *
 * It recentres again when the headset reports a reference-space reset, which
 * is what the system "recentre" gesture produces.
 *
 * It also keeps count of how far the head has since drifted from the seat.
 * It does not act on that itself: the experience asks for a recentre, and only
 * in a dark moment (see drift.ts).
 *
 * There is no locomotion, so nothing else ever moves the rig.
 */
export class SeatSystem extends createSystem({}, {}) {
  private needsRecentre = true;
  private refSpace: XRReferenceSpace | null = null;
  private wasInSession = false;
  private readonly euler = new Euler();
  private readonly headRotation = new Quaternion();
  private readonly headPosition = new Vector3();

  /** Number of recentres so far. Read by the dev overlay and by tests. */
  recentreCount = 0;

  /** How far the head is from the seat across the floor, metres. 0 when there is no session. */
  drift = 0;
  private readonly seat = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly headNow = new Vector3();

  /** Ask for a fresh recentre on the next tracked frame. */
  requestRecentre(): void {
    this.needsRecentre = true;
  }

  private readonly handleReset = (): void => {
    this.needsRecentre = true;
  };

  private watch(refSpace: XRReferenceSpace | null): void {
    if (refSpace === this.refSpace) return;
    this.refSpace?.removeEventListener("reset", this.handleReset);
    this.refSpace = refSpace;
    refSpace?.addEventListener("reset", this.handleReset);
  }

  update(): void {
    const session = this.xrManager.getSession();
    if (!session) {
      if (this.wasInSession) {
        this.wasInSession = false;
        this.watch(null);
        this.needsRecentre = true;
        this.player.position.set(0, 0, 0);
        this.player.quaternion.identity();
      }
      this.drift = 0;
      return;
    }
    this.wasInSession = true;

    const refSpace = this.xrManager.getReferenceSpace();
    const frame = this.xrManager.getFrame();
    if (!refSpace || !frame) return;
    this.watch(refSpace);

    const pose = frame.getViewerPose(refSpace);
    if (!pose) return;
    const { position: p, orientation: o } = pose.transform;

    if (!this.needsRecentre) {
      // Where the head is in the world, with the rig as it stands.
      this.headNow.set(p.x, p.y, p.z).applyQuaternion(this.player.quaternion).add(this.player.position);
      this.drift = horizontalDrift(this.headNow, this.seat);
      return;
    }

    this.headRotation.set(o.x, o.y, o.z, o.w);
    const yaw = this.euler.setFromQuaternion(this.headRotation, "YXZ").y;

    // rig * head = seat  =>  rig turns by -yaw, then shifts the head onto the eye point.
    this.player.quaternion.setFromAxisAngle(UP, -yaw);
    this.headPosition.set(p.x, p.y, p.z).applyQuaternion(this.player.quaternion);
    this.player.position.set(
      -this.headPosition.x,
      SEAT.eyeHeight - this.headPosition.y,
      -this.headPosition.z,
    );
    this.player.updateMatrixWorld(true);

    this.needsRecentre = false;
    this.recentreCount += 1;
    this.drift = 0;
  }
}
