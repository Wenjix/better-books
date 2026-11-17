import { describe, expect, it } from "vitest";
import { walkinCredit } from "./walkinCredit.js";

const walkin = {
  file: "walkin.mp4", seconds: 10, fps: 30, width: 1248, height: 720,
  rect: { x: 0.0125, y: 0, width: 0.975, height: 1 },
  label: "Step past the frame",
  caption: "A world model continues the painting from here.",
  credit: "Generated with LingBot World 2 on Reactor, from Hess's painting.",
};

describe("walkinCredit", () => {
  it("credits a plate's clip, in the words its content gives, once the walk-in is let out", () => {
    expect(walkinCredit({ walkin }, true)).toBe("Generated with LingBot World 2 on Reactor, from Hess's painting.");
  });

  it("says nothing while the walk-in is held back: readers are not shown the clip, so it is not credited to them", () => {
    expect(walkinCredit({ walkin }, false)).toBeNull();
  });

  it("says nothing for a plate with no clip, or with an entry the build would pass over", () => {
    expect(walkinCredit({}, true)).toBeNull();
    expect(walkinCredit({ walkin: { ...walkin, caption: "" } }, true)).toBeNull();
  });
});
