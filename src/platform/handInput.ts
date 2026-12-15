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
  fallback?: { source?: XRInputSource; selecting?: ReadonlySet<XRInputSource> },
): Sample {
  const source = pad?.inputSource ?? fallback?.source;
  if (!source || !Array.from(current).includes(source)) return null;
  const buttons = source.gamepad?.buttons;
  let pressed = false;
  if (buttons && buttons.length > 0) {
    const selectButton = buttons[0];
    if (typeof selectButton?.pressed !== "boolean" || !Number.isFinite(selectButton.value)) return null;
    pressed = pad ? pad.getSelecting() : selectButton.pressed || !!fallback?.selecting?.has(source);
  } else if (fallback?.selecting) {
    // Standard WebXR `generic-hand` sources (such as OpenXR/PICO runtimes without synthetic
    // gamepad buttons) report pinch through XRSession selectstart/selectend events.
    pressed = fallback.selecting.has(source);
  } else {
    return null;
  }
  try {
    if ((!aimingWithEyes || !source.hand) && !hasTrackedPose(frame.getPose(source.targetRaySpace, space))) return null;
    const wrist = source.hand?.get("wrist");
    if (source.hand && (!wrist || !hasTrackedPose(frame.getJointPose?.(wrist, space)))) return null;
    return { source, pressed };
  } catch {
    // Removing a hand can invalidate its spaces before the source list updates.
    return null;
  }
}

/** Tracks active primary-action (`selectstart`/`selectend`) state per XRInputSource on a session. */
export class SessionSelections {
  private session: XRSession | null = null;
  readonly active = new Set<XRInputSource>();

  private readonly onSelectStart = (event: XRInputSourceEvent): void => {
    if (event.inputSource) this.active.add(event.inputSource);
  };

  private readonly onSelectEnd = (event: XRInputSourceEvent): void => {
    if (event.inputSource) this.active.delete(event.inputSource);
  };

  private readonly onSourcesChange = (event: XRInputSourcesChangeEvent): void => {
    for (const removed of event.removed ?? []) this.active.delete(removed);
  };

  private readonly onEnd = (): void => {
    this.attach(null);
  };

  attach(session: XRSession | null): void {
    if (session === this.session) return;
    if (this.session) {
      this.session.removeEventListener("selectstart", this.onSelectStart);
      this.session.removeEventListener("selectend", this.onSelectEnd);
      this.session.removeEventListener("inputsourceschange", this.onSourcesChange);
      this.session.removeEventListener("end", this.onEnd);
    }
    this.active.clear();
    this.session = session;
    if (session) {
      session.addEventListener("selectstart", this.onSelectStart);
      session.addEventListener("selectend", this.onSelectEnd);
      session.addEventListener("inputsourceschange", this.onSourcesChange);
      session.addEventListener("end", this.onEnd);
    }
  }
}

/** 0.2.2 MultiPointer.update moves the handed ray and synchronously dispatches its
 * pointer.down. Scope dispatch to that instance, without guessing numeric pointer IDs. */
export function installHandInput(world: World, onAimChange: (eyes: boolean) => void): void {
  const xr = world.renderer.xr;
  const tracker = new TrackedEyes();
  const selections = new SessionSelections();
  let eyes: EyeAim | undefined;
  let activeEye: XRInputSource | undefined;
  let lastEyePoseAt = -Infinity;
  let hadEyePose = false;
  /** The hand, and its source, whose pinch put the eye pointer down. Only that hand lets it up. */
  let eyeHand: { side: Side; source: object } | null = null;
  let lastFrame: XRFrame | null = null;
  let samples: Record<Side, Sample> = { left: null, right: null };
  const lastSource: Record<Side, object | null> = { left: null, right: null };
  const wasPressed: Record<Side, boolean> = { left: false, right: false };
  const primarySources = (world.input as unknown as { primaryInputSources?: Partial<Record<Side, XRInputSource>> })
    .primaryInputSources;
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
        selections.attach(session);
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
          const currentSources = Array.from(session.inputSources);
          for (const hand of sides) {
            const fallbackSource =
              primarySources?.[hand] ?? currentSources.find((candidate) => candidate.handedness === hand);
            samples[hand] = sampleSource(frame, space, session.inputSources, world.input.gamepads[hand], !!pose, {
              source: fallbackSource,
              selecting: selections.active,
            });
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
        const sample = samples[side];
        const sameSource = !!sample && sample.source === lastSource[side];
        const prevPressed = sameSource ? wasPressed[side] : false;
        lastSource[side] = sample?.source ?? null;
        wasPressed[side] = sample?.pressed ?? false;
        const hasButtons = !!((sample?.source as XRInputSource | undefined)?.gamepad?.buttons?.length);
        const effectiveEdges =
          connected && hasButtons
            ? edges
            : {
                selectStart: sameSource && !prevPressed && !!sample?.pressed,
                selectEnd: sameSource && prevPressed && !sample?.pressed,
                squeezeStart: false,
                squeezeEnd: false,
              };
        const isConnected = !!sample && (connected || !hasButtons);
        const handRay = isConnected && !activeEye;
        update(handRay, delta, time, handRay ? effectiveEdges : undefined);
        if (
          hadEyePose &&
          isConnected &&
          sample &&
          cycles.canPress(side) &&
          effectiveEdges?.selectStart &&
          eyes?.press(timeStamp)
        )
          eyeHand = { side, source: sample.source };
      } finally {
        dispatching = null;
      }
    };
  }
}
