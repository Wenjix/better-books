import type { World } from "@iwsdk/core";
import { EyeAim, hasTrackedPose, TrackedEyes } from "./eyeAim.js";

export const sides = ["left", "right"] as const;
type Side = (typeof sides)[number];
export type Sample = { source: object; pressed: boolean } | null;

/** A press belongs to one frame, one current source and one target. */
export class PressCycles {
  private previous: Record<Side, Sample> = { left: null, right: null };
  private acquired: Record<Side, boolean> = { left: false, right: false };
  private eligible = new Set<Side>();
  /** The hand whose pinch made the last choice, for as long as it holds that pinch. */
  private owner: Side | null = null;
  ready = false;

  sample(current: Record<Side, Sample>): void {
    this.eligible.clear();
    this.ready = false;
    // A choice is one hand's. While that hand holds its pinch no other pinch counts, and one begun
    // meanwhile is spent. Once it opens, or is lost, the next fresh pinch may choose. A hand that
    // only rests with thumb on finger has chosen nothing, so it never holds the other hand back.
    const owner = this.owner;
    if (owner && !(current[owner]?.pressed && current[owner]?.source === this.previous[owner]?.source)) this.owner = null;
    for (const side of sides) {
      const now = current[side];
      const old = this.previous[side];
      if (!now || old?.source !== now.source) this.acquired[side] = false;
      if (!now) continue;
      if (!now.pressed) this.acquired[side] = true;
      if (this.acquired[side]) this.ready = true;
      if (this.acquired[side] && !this.owner && now.pressed && old && !old.pressed) this.eligible.add(side);
    }
    this.previous = current;
  }

  claim(side: Side): boolean {
    if (!this.eligible.has(side)) return false;
    this.eligible.clear();
    this.owner = side;
    return true;
  }

  canPress(side: Side): boolean {
    return this.eligible.has(side);
  }

  reset(): void {
    this.sample({ left: null, right: null });
  }
}

export const cycles = new PressCycles();
let dispatching: Side | null = null;
export const acceptRay = (): boolean => dispatching !== null && cycles.claim(dispatching);

export function sampleSource(
  frame: XRFrame,
  space: XRReferenceSpace,
  current: XRInputSourceArray,
  pad: { inputSource: XRInputSource; getSelecting(): boolean } | undefined,
  aimingWithEyes = false,
): Sample {
  const source = pad?.inputSource;
  if (!source || !Array.from(current).includes(source)) return null;
  const selectButton = source.gamepad?.buttons[0];
  if (typeof selectButton?.pressed !== "boolean" || !Number.isFinite(selectButton.value)) return null;
  try {
    if ((!aimingWithEyes || !source.hand) && !hasTrackedPose(frame.getPose(source.targetRaySpace, space))) return null;
    const wrist = source.hand?.get("wrist");
    if (source.hand && (!wrist || !hasTrackedPose(frame.getJointPose?.(wrist, space)))) return null;
    return { source, pressed: pad.getSelecting() };
  } catch {
    // Removing a hand can invalidate its spaces before the source list updates.
    return null;
  }
}

/** 0.2.2 MultiPointer.update moves the handed ray and synchronously dispatches its
 * pointer.down. Scope dispatch to that instance, without guessing numeric pointer IDs. */
export function installHandInput(world: World, onAimChange: (eyes: boolean) => void): void {
  const xr = world.renderer.xr;
  const tracker = new TrackedEyes();
  let eyes: EyeAim | undefined;
  let activeEye: XRInputSource | undefined;
  let lastEyePoseAt = -Infinity;
  let hadEyePose = false;
  /** The hand, and its source, whose pinch put the eye pointer down. Only that hand lets it up. */
  let eyeHand: { side: Side; source: object } | null = null;
  let lastFrame: XRFrame | null = null;
  let samples: Record<Side, Sample> = { left: null, right: null };
  for (const side of sides) {
    const pointer = world.input.multiPointers[side];
    const update = pointer.update.bind(pointer);
    pointer.update = (connected, delta, time, edges) => {
      const frame = xr.getFrame();
      const timeStamp = performance.now();
      if (frame !== lastFrame || !frame) {
        lastFrame = frame;
        const space = xr.getReferenceSpace();
        const session = xr.getSession();
        samples = { left: null, right: null };
        const visible = space && frame && session?.visibilityState === "visible" && !document.hidden;
        const pose = visible ? tracker.sample(session, frame, space) : null;
        if (pose) lastEyePoseAt = timeStamp;
        // A brief blink clears the target. Keep the hand ray asleep until a longer loss or disconnect.
        const blinking = visible && activeEye === tracker.source && timeStamp - lastEyePoseAt < 180;
        const source = pose || blinking ? tracker.source : undefined;
        if (source !== activeEye || !!pose !== hadEyePose) {
          // A pinch begun with the old aim cannot act on a different target after handoff.
          cycles.reset();
          eyes?.clear(timeStamp);
          eyeHand = null;
          if (!!source !== !!activeEye) onAimChange(!!source);
          activeEye = source;
          hadEyePose = !!pose;
        }
        if (visible) {
          for (const hand of sides) {
            samples[hand] = sampleSource(frame, space, session.inputSources, world.input.gamepads[hand], !!pose);
          }
        }
        cycles.sample(samples);
        if (pose) {
          eyes ??= new EyeAim(world);
          eyes.move(pose, delta, timeStamp);
          // The pinch that chose lets go, or its hand is lost or changes. A hand that only rests with
          // thumb on finger has chosen nothing, so it never keeps the eye pointer down for the other.
          const owner = eyeHand && samples[eyeHand.side];
          if (eyeHand && !(owner?.pressed && owner.source === eyeHand.source)) {
            eyes.release(timeStamp);
            eyeHand = null;
          }
        }
      }
      dispatching = side;
      try {
        const handRay = connected && !!samples[side] && !activeEye;
        update(handRay, delta, time, handRay ? edges : undefined);
        const sample = samples[side];
        if (hadEyePose && connected && sample && cycles.canPress(side) && edges?.selectStart && eyes?.press(timeStamp))
          eyeHand = { side, source: sample.source };
      } finally {
        dispatching = null;
      }
    };
  }
}
