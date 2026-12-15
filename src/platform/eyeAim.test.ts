import { expect, it } from "vitest";
import { Matrix4 } from "three";
import { TrackedEyes } from "./eyeAim.js";

it("accepts an independently tracked eye ray and falls back on denial, a head cursor or stale data", () => {
  const tracker = new TrackedEyes();
  const head = new Matrix4(), gaze = new Matrix4();
  const source = { targetRayMode: "gaze", handedness: "none", profiles: ["generic-eye-tracker"], targetRaySpace: {} };
  const session = { enabledFeatures: ["hand-tracking"], inputSources: [], trackedSources: [source] };
  const pose = () => ({ transform: { matrix: gaze.toArray() } });
  const frame = { getPose: pose, getViewerPose: () => ({ transform: { matrix: head.toArray() } }) };
  const sample = () => tracker.sample(session as unknown as XRSession, frame as unknown as XRFrame, {} as XRReferenceSpace);
  expect(sample()).toBeNull();
  session.enabledFeatures.push("gaze-tracking");
  expect(sample()).toBeNull();
  gaze.makeRotationY(0.1);
  expect(sample()).toEqual(pose());
  gaze.identity();
  expect(sample()).toEqual(pose());
  gaze.elements[0] = NaN;
  expect(sample()).toBeNull();
  gaze.identity();
  frame.getPose = () => { throw Error("Withdrawn XRSpace"); };
  expect(sample()).toBeNull();
  session.trackedSources = [];
  expect(sample()).toBeNull();
  frame.getPose = pose;
  session.trackedSources = [{ ...source }];
  expect(sample()).toBeNull();
});

it("finds the eye ray behind a head cursor listed first, and keeps it through a blink", () => {
  const tracker = new TrackedEyes();
  const head = new Matrix4(), eyes = new Matrix4().makeRotationY(0.1);
  const cursor = { targetRayMode: "gaze", handedness: "none", profiles: ["generic-eye-tracker"], targetRaySpace: { head: true } };
  const eye = { targetRayMode: "gaze", handedness: "none", profiles: ["generic-eye-tracker"], targetRaySpace: { head: false } };
  const session = { enabledFeatures: ["hand-tracking", "gaze-tracking"], inputSources: [], trackedSources: [cursor, eye] };
  let blinking = false;
  const frame = {
    getPose: (space: { head: boolean }) => space.head ? { transform: { matrix: head.toArray() } } : blinking ? null : { transform: { matrix: eyes.toArray() } },
    getViewerPose: () => ({ transform: { matrix: head.toArray() } }),
  };
  const sample = () => tracker.sample(session as unknown as XRSession, frame as unknown as XRFrame, {} as XRReferenceSpace);
  expect(sample()?.transform.matrix).toEqual(eyes.toArray());
  expect(tracker.source).toBe(eye);
  // A blink: no pose this frame, but the eye ray is still the one being followed.
  blinking = true;
  expect(sample()).toBeNull();
  expect(tracker.source).toBe(eye);
  blinking = false;
  // Back at dead centre, already known to be the eyes.
  eyes.identity();
  expect(sample()?.transform.matrix).toEqual(eyes.toArray());
});

it("accepts OpenXR/PICO eye-gaze-interaction permission tokens", () => {
  const tracker = new TrackedEyes();
  const head = new Matrix4();
  const gaze = new Matrix4().makeRotationY(-0.08);
  const source = { targetRayMode: "gaze", handedness: "none", profiles: ["generic-eye-tracker"], targetRaySpace: {} };
  const session = { enabledFeatures: ["hand-tracking", "eye-gaze-interaction"], inputSources: [source] };
  const frame = {
    getPose: () => ({ transform: { matrix: gaze.toArray() } }),
    getViewerPose: () => ({ transform: { matrix: head.toArray() } }),
  };
  const pose = tracker.sample(session as unknown as XRSession, frame as unknown as XRFrame, {} as XRReferenceSpace);
  expect(pose?.transform.matrix).toEqual(gaze.toArray());
});
