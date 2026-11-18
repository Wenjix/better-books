import { expect, it } from "vitest";
import { PressCycles, sampleSource } from "./handInput.js";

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
  const pose = { transform: { matrix: new Float32Array(16) } };
  let ray: typeof pose | null = pose,
    joint: object | null = {};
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
  joint = {};
  ray = null;
  expect(sample([source])).toBeNull();
  ray = pose;
  pose.transform.matrix[0] = NaN;
  expect(sample([source])).toBeNull();
});
