import { afterEach, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { PinchTarget, setPinchScope } from "./pinch.js";

afterEach(() => setPinchScope(() => true));
it("removes covered hit meshes and invalidates an outstanding screen press when the scope changes", () => {
  const target = new Group();
  let actions = 0;
  const pinch = new PinchTarget(target, { onPinch: () => actions++ });
  const event = {
    pointerType: "screen-mouse",
    pointerId: 1,
    clientX: 1,
    clientY: 1,
    button: 0,
    ray: { origin: new Vector3() },
    point: new Vector3(0, 0, -1),
  };
  const dispatch = (type: string, x = 1) => target.dispatchEvent({ ...event, type, clientX: x } as never);
  dispatch("pointerdown");
  setPinchScope(() => false);
  expect(target.pointerEvents).toBe("none");
  setPinchScope(() => true);
  dispatch("pointerup");
  expect(actions).toBe(0);
  dispatch("pointerdown");
  dispatch("pointerup", 30);
  expect(actions).toBe(0);
  dispatch("pointerdown");
  dispatch("pointermove", 30);
  dispatch("pointermove", 1);
  dispatch("pointerup");
  expect(actions).toBe(0);
  dispatch("pointerdown");
  dispatch("pointerup");
  expect(actions).toBe(1);
  pinch.dispose();
});

it("keeps aim feedback on the current hand across a scope change and a late leave from the other hand", () => {
  const obj = new Group();
  const feedback: boolean[] = [];
  const target = new PinchTarget(obj, { onPinch() {}, onHover: hot => feedback.push(hot) });
  const event = (type: string, pointerId: number) => obj.dispatchEvent({ type, pointerId } as never);
  event("pointerenter", 1);
  setPinchScope(() => false);
  setPinchScope(() => true);
  event("pointerenter", 2);
  event("pointerleave", 1);
  event("pointerenter", 2);
  expect(feedback).toEqual([true, false, true]);
  event("pointerleave", 2);
  expect(feedback).toEqual([true, false, true, false]);
  target.dispose();
});
