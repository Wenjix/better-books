import { createRayPointer } from "@pmndrs/pointer-events";
import type { World } from "@iwsdk/core";
import { Group, Matrix4, Mesh, MeshBasicMaterial, Object3D, Quaternion, RingGeometry, Vector3 } from "three";

export function hasTrackedPose(pose: XRPose | null | undefined): pose is XRPose {
  const m = pose?.transform.matrix;
  return !!m && m[15] === 1 && m.every(Number.isFinite) && Math.hypot(m[8], m[9], m[10]) > 0;
}

/** 'gaze' can also mean a head cursor. Require evidence of eye tracking and an independent ray. */
export class TrackedEyes {
  source?: XRInputSource;
  /** Sources seen to point away from where the head points: eye rays, not head cursors. */
  private readonly independent = new WeakSet<XRInputSource>();

  sample(session: XRSession, frame: XRFrame, space: XRReferenceSpace): XRPose | null {
    const grants = session.enabledFeatures;
    const granted =
      grants?.includes("gaze-tracking") ||
      grants?.includes("eye-tracking") ||
      grants?.includes("eye-gaze-interaction");
    const eye = (s: XRInputSource) => s.targetRayMode === "gaze" && s.handedness === "none" &&
      (granted || (!grants && s.profiles.some(profile => /eye/i.test(profile))));
    const candidates: XRInputSource[] = [];
    const { trackedSources } = session as XRSession & { trackedSources?: XRInputSourceArray };
    for (const sources of [session.inputSources, trackedSources]) {
      for (const candidate of sources ?? []) if (eye(candidate) && !candidates.includes(candidate)) candidates.push(candidate);
    }
    // The ray already followed comes first while it is still offered. A head cursor listed ahead of
    // the eye ray must not hide it: every candidate is tried until one proves to be the eyes.
    const current = this.source && candidates.includes(this.source) ? this.source : undefined;
    const ordered = current ? [current, ...candidates.filter(c => c !== current)] : candidates;
    let head: Float32Array | undefined;
    for (const candidate of ordered) {
      let pose: XRPose | null | undefined;
      try {
        pose = frame.getPose(candidate.targetRaySpace, space);
      } catch {
        // A source can be withdrawn before the frame's input-source list catches up.
        pose = null;
      }
      const known = this.independent.has(candidate);
      if (!hasTrackedPose(pose)) {
        // A blink: the eye ray already followed keeps its place, with no aim this frame.
        if (known) {
          this.source = candidate;
          return null;
        }
        continue;
      }
      if (!known) {
        head ??= frame.getViewerPose(space)?.transform.matrix;
        const gaze = pose.transform.matrix;
        // Allow the eyes to return to dead centre after divergence has been observed.
        if (!head || Math.hypot(gaze[8] - head[8], gaze[9] - head[9], gaze[10] - head[10]) < 0.0001) continue;
        this.independent.add(candidate);
      }
      this.source = candidate;
      return pose;
    }
    this.source = current ?? candidates[0];
    return null;
  }
}

/** A single eye ray shares the scene's hit tests, hover highlights and pinch targets with the hands. */
export class EyeAim {
  readonly space = new Group();
  readonly pointer;
  private readonly reticle = new Mesh(new RingGeometry(0.47, 1, 32), new MeshBasicMaterial({
    color: 0x302922, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly scale = new Vector3();
  private previous?: Object3D;
  private down = false;
  private active = false;
  steady = false;

  constructor(private readonly world: World) {
    world.player.add(this.space);
    this.pointer = createRayPointer(() => world.camera, { current: this.space }, { source: "gaze" }, { contextMenuButton: -1 });
    const ink = new Mesh(new RingGeometry(0.6, 0.86, 32), new MeshBasicMaterial({
      color: 0xfff3d6, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this.reticle.name = "Eye aim";
    this.reticle.renderOrder = 80;
    ink.renderOrder = 81;
    this.reticle.add(ink);
    this.reticle.pointerEvents = "none";
    this.reticle.visible = false;
    world.scene.add(this.reticle);
  }

  move(pose: XRPose, delta: number, timeStamp: number): void {
    this.matrix.fromArray(pose.transform.matrix).decompose(this.position, this.rotation, this.scale);
    // Settle tiny tracking fluctuations, snap immediately to a new fixation.
    const blend = this.active && this.space.quaternion.angleTo(this.rotation) < 0.02
      ? 1 - Math.exp(-Math.max(delta, 0) / 0.022) : 1;
    this.space.position.copy(this.position);
    this.space.quaternion.slerp(this.rotation, blend);
    this.space.updateMatrix();
    this.active = true;
    this.pointer.move(this.world.scene, { timeStamp });
    const hit = this.pointer.getIntersection();
    const target = hit && !hit.object.isVoidObject && hit.object.userData.actionable !== false ? hit.object : undefined;
    this.steady = !!target && target === this.previous;
    this.previous = target;
    this.reticle.visible = !!target;
    if (target && hit) {
      this.reticle.position.copy(hit.point);
      this.space.getWorldQuaternion(this.reticle.quaternion);
      this.reticle.scale.setScalar(Math.max(0.0015, hit.distance * 0.0035));
    }
  }

  /** Whether the pinch went down on what the eyes rest on. */
  press(timeStamp: number): boolean {
    if (!this.steady || this.down) return false;
    this.down = true;
    this.pointer.down({ button: 0, timeStamp });
    return true;
  }

  release(timeStamp: number): void {
    if (!this.down) return;
    this.down = false;
    this.pointer.up({ button: 0, timeStamp });
  }

  clear(timeStamp: number): void {
    if (!this.active) return;
    this.release(timeStamp);
    this.pointer.exit({ timeStamp });
    this.previous = undefined;
    this.steady = this.active = this.reticle.visible = false;
  }
}
