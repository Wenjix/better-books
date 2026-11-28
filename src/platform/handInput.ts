import type { World } from "@iwsdk/core";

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
      if (!this.owner && now.pressed && old && old.source === now.source && !old.pressed) this.eligible.add(side);
    }
    this.previous = current;
  }

  claim(side: Side): boolean {
    if (!this.eligible.has(side)) return false;
    this.eligible.clear();
    this.owner = side;
    return true;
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
): Sample {
  const source = pad?.inputSource;
  if (!source || !Array.from(current).includes(source)) return null;
  const selectButton = source.gamepad?.buttons[0];
  if (typeof selectButton?.pressed !== "boolean" || !Number.isFinite(selectButton.value)) return null;
  const pose = frame.getPose(source.targetRaySpace, space);
  if (!pose || !pose.transform.matrix.every(Number.isFinite)) return null;
  const wrist = source.hand?.get("wrist");
  if (source.hand && (!wrist || !frame.getJointPose?.(wrist, space))) return null;
  return { source, pressed: pad.getSelecting() };
}

/** 0.2.2 MultiPointer.update moves the handed ray and synchronously dispatches its
 * pointer.down. Scope dispatch to that instance, without guessing numeric pointer IDs. */
export function installHandInput(world: World): void {
  const xr = world.renderer.xr;
  let lastFrame: XRFrame | null = null;
  let samples: Record<Side, Sample> = { left: null, right: null };
  for (const side of sides) {
    const pointer = world.input.multiPointers[side];
    const update = pointer.update.bind(pointer);
    pointer.update = (connected, delta, time, edges) => {
      const frame = xr.getFrame();
      if (frame !== lastFrame || !frame) {
        lastFrame = frame;
        const space = xr.getReferenceSpace();
        const session = xr.getSession();
        samples = { left: null, right: null };
        if (space && frame && session?.visibilityState === "visible" && !document.hidden) {
          for (const hand of sides) {
            samples[hand] = sampleSource(frame, space, session.inputSources, world.input.gamepads[hand]);
          }
        }
        cycles.sample(samples);
      }
      dispatching = side;
      try {
        update(connected && !!samples[side], delta, time, samples[side] ? edges : undefined);
      } finally {
        dispatching = null;
      }
    };
  }
}
