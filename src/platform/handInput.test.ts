import { expect, it } from "vitest";
import { PressCycles, SessionSelections, sampleSource } from "./handInput.js";

it("requires release on acquisition, pose recovery and replacement; consumes both simultaneous presses", () => {
  const cycles = new PressCycles();
  let source = {};
  const sample = (left: boolean | null, right: boolean | null = null) =>
    cycles.sample({
      left: left === null ? null : { source, pressed: left },
      right: right === null ? null : { source, pressed: right },
    });
  sample(true);
  expect(cycles.claim("left")).toBe(false);
  sample(false, false);
  sample(true, true);
  expect(cycles.claim("right")).toBe(true);
  expect(cycles.claim("left")).toBe(false);
  sample(false, true);
  sample(true, true);
  expect(cycles.claim("left")).toBe(false);
  sample(null);
  sample(true);
  expect(cycles.claim("left")).toBe(false);
  sample(false);
  source = {};
  sample(true);
  expect(cycles.claim("left")).toBe(false);
  sample(false);
  sample(true);
  expect(cycles.claim("left")).toBe(true);
  expect(cycles.claim("left")).toBe(false);
});

it("requires current membership, wrist tracking, a finite ray pose and a usable selection button", () => {
  const wrist = {} as XRJointSpace;
  const button = { pressed: false, value: 0 };
  const source = {
    hand: new Map([["wrist", wrist]]),
    targetRaySpace: {},
    gamepad: { buttons: [button] },
  } as unknown as XRInputSource;
  const pad = { inputSource: source, getSelecting: () => false };
  const pose = { transform: { matrix: Float32Array.of(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1) } };
  let ray: typeof pose | null = pose,
    joint: typeof pose | null = pose;
  const frame = { getPose: () => ray, getJointPose: () => joint } as unknown as XRFrame;
  const sample = (sources: XRInputSource[]) =>
    sampleSource(frame, {} as XRReferenceSpace, sources as unknown as XRInputSourceArray, pad);
  expect(sample([source])).toEqual({ source, pressed: false });
  button.value = NaN;
  expect(sample([source])).toBeNull();
  button.value = 0;
  expect(sample([])).toBeNull();
  joint = null;
  expect(sample([source])).toBeNull();
  joint = { transform: { matrix: pose.transform.matrix.slice() } };
  joint.transform.matrix[12] = NaN;
  expect(sample([source])).toBeNull();
  joint = pose;
  ray = null;
  expect(sample([source])).toBeNull();
  expect(sampleSource(frame, {} as XRReferenceSpace, [source] as unknown as XRInputSourceArray, pad, true))
    .toEqual({ source, pressed: false });
  ray = pose;
  pose.transform.matrix[0] = NaN;
  expect(sample([source])).toBeNull();
  pose.transform.matrix.fill(0);
  expect(sample([source])).toBeNull();
  frame.getPose = () => { throw Error("Withdrawn hand"); };
  expect(sample([source])).toBeNull();
});

it("lets one hand keep choosing while the other rests with its fingers together", () => {
  const cycles = new PressCycles();
  const left = {},
    right = {};
  const sample = (l: boolean, r: boolean) =>
    cycles.sample({ left: { source: left, pressed: l }, right: { source: right, pressed: r } });
  // The left hand lies in the lap, thumb on finger, and never opens.
  sample(true, false);
  sample(true, true);
  expect(cycles.claim("right")).toBe(true);
  sample(true, false);
  sample(true, true);
  expect(cycles.claim("right")).toBe(true);
  sample(true, false);
  sample(true, true);
  // The resting hand itself never chooses: it has not been seen open.
  expect(cycles.claim("left")).toBe(false);
  expect(cycles.claim("right")).toBe(true);
});

it("holds back a second hand's pinch while the first holds its own, and makes it open before it may choose", () => {
  const cycles = new PressCycles();
  const left = {},
    right = {};
  const sample = (l: boolean, r: boolean) =>
    cycles.sample({ left: { source: left, pressed: l }, right: { source: right, pressed: r } });
  sample(false, false);
  sample(true, false);
  expect(cycles.claim("left")).toBe(true);
  // The right hand pinches a moment later, the left still held: one choice, not two.
  sample(true, true);
  expect(cycles.claim("right")).toBe(false);
  // The left lets go. The right's pinch began under the first one and is spent.
  sample(false, true);
  expect(cycles.claim("right")).toBe(false);
  sample(false, false);
  sample(false, true);
  expect(cycles.claim("right")).toBe(true);
});

it("samples gamepad-less WebXR hands via XRSession selectstart and selectend events", () => {
  const wrist = {} as XRJointSpace;
  const handWithoutGamepad = {
    handedness: "right",
    hand: new Map([["wrist", wrist]]),
    targetRaySpace: {},
    gamepad: undefined,
  } as unknown as XRInputSource;
  const handWithEmptyButtons = {
    handedness: "left",
    hand: new Map([["wrist", wrist]]),
    targetRaySpace: {},
    gamepad: { buttons: [] },
  } as unknown as XRInputSource;
  const pose = { transform: { matrix: Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1) } };
  const frame = { getPose: () => pose, getJointPose: () => pose } as unknown as XRFrame;

  const sessionTarget = new EventTarget() as unknown as XRSession;
  const selections = new SessionSelections();
  selections.attach(sessionTarget);

  const sources = [handWithoutGamepad, handWithEmptyButtons] as unknown as XRInputSourceArray;
  expect(
    sampleSource(frame, {} as XRReferenceSpace, sources, undefined, false, {
      source: handWithoutGamepad,
      selecting: selections.active,
    }),
  ).toEqual({ source: handWithoutGamepad, pressed: false });

  sessionTarget.dispatchEvent(Object.assign(new Event("selectstart"), { inputSource: handWithoutGamepad }));
  expect(
    sampleSource(frame, {} as XRReferenceSpace, sources, undefined, false, {
      source: handWithoutGamepad,
      selecting: selections.active,
    }),
  ).toEqual({ source: handWithoutGamepad, pressed: true });

  sessionTarget.dispatchEvent(Object.assign(new Event("selectend"), { inputSource: handWithoutGamepad }));
  expect(
    sampleSource(frame, {} as XRReferenceSpace, sources, undefined, false, {
      source: handWithoutGamepad,
      selecting: selections.active,
    }),
  ).toEqual({ source: handWithoutGamepad, pressed: false });

  sessionTarget.dispatchEvent(Object.assign(new Event("selectstart"), { inputSource: handWithEmptyButtons }));
  expect(
    sampleSource(frame, {} as XRReferenceSpace, sources, undefined, false, {
      source: handWithEmptyButtons,
      selecting: selections.active,
    }),
  ).toEqual({ source: handWithEmptyButtons, pressed: true });

  sessionTarget.dispatchEvent(Object.assign(new Event("inputsourceschange"), { removed: [handWithEmptyButtons] }));
  expect(selections.active.has(handWithEmptyButtons)).toBe(false);
});
