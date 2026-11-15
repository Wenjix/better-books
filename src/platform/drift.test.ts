import { describe, expect, it } from "vitest";
import { horizontalDrift, shouldReanchor } from "./drift.js";

describe("horizontalDrift", () => {
  it("is how far the head is from the seat across the floor; height does not count", () => {
    expect(horizontalDrift({ x: 0.3, y: 0.9, z: -0.4 }, { x: 0, y: 1.2, z: 0 })).toBeCloseTo(0.5);
    expect(horizontalDrift({ x: 0, y: 0.4, z: 0 }, { x: 0, y: 1.2, z: 0 })).toBe(0);
  });
});

describe("shouldReanchor", () => {
  it("leaves a reader who has not drifted far where they are", () => {
    expect(shouldReanchor({ drift: 0.3, state: "between", returning: false })).toBe(false);
    expect(shouldReanchor({ drift: 0.5, state: "between", returning: false })).toBe(false);
  });
  it("re-anchors in the dark moment between plates", () => {
    expect(shouldReanchor({ drift: 0.7, state: "between", returning: false })).toBe(true);
  });
  it("never re-anchors while a plate is up or open", () => {
    expect(shouldReanchor({ drift: 2, state: "plate", returning: false })).toBe(false);
    expect(shouldReanchor({ drift: 2, state: "inside", returning: false })).toBe(false);
    expect(shouldReanchor({ drift: 2, state: "inside", returning: true })).toBe(false);
    expect(shouldReanchor({ drift: 2, state: "plate", returning: true })).toBe(false);
  });
  it("re-anchors at the book when the reader comes back from an absence, which is dark too", () => {
    expect(shouldReanchor({ drift: 0.7, state: "page", returning: true })).toBe(true);
    expect(shouldReanchor({ drift: 0.7, state: "book", returning: true })).toBe(true);
  });
  it("does not move the lit book under a reader who is looking at it", () => {
    expect(shouldReanchor({ drift: 0.7, state: "page", returning: false })).toBe(false);
  });
});
