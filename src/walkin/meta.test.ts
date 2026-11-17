import { describe, expect, it } from "vitest";
import { readWalkin, walkinProblems } from "./meta.js";

const good = {
  file: "walkin.mp4",
  seconds: 10,
  fps: 30,
  width: 1248,
  height: 720,
  rect: { x: 0.0125, y: 0, width: 0.975, height: 1 },
  match: 0.916,
  bytes: 2819238,
  sha256: "5f5a64dc452fb17badfb9364139f9abcd18172b186a3eb084f9d897d20687354",
  label: "Step past the frame",
  caption: "A world model continues the painting from here.",
  credit: "Generated with LingBot World 2 on Reactor, from Hess's painting.",
};

describe("walkinProblems", () => {
  it("finds nothing wrong with a whole entry", () => {
    expect(walkinProblems(good)).toEqual([]);
  });

  it("wants the entry as walkin:prep prints it", () => {
    expect(walkinProblems("walkin.mp4")[0]).toMatch(/must be an object/);
    expect(walkinProblems({ ...good, file: "../other/clip.mp4" })[0]).toMatch(/file/);
    expect(walkinProblems({ ...good, file: "clip.webm" })[0]).toMatch(/file/);
    expect(walkinProblems({ ...good, seconds: 0 })[0]).toMatch(/seconds/);
    expect(walkinProblems({ ...good, seconds: 45 })[0]).toMatch(/seconds/);
    expect(walkinProblems({ ...good, fps: 0 })[0]).toMatch(/fps/);
  });

  it("wants the first frame's place to lie inside the picture", () => {
    expect(walkinProblems({ ...good, rect: undefined })[0]).toMatch(/rect/);
    expect(walkinProblems({ ...good, rect: { x: 0.2, y: 0, width: 0.9, height: 1 } })[0]).toMatch(/inside the picture/);
    expect(walkinProblems({ ...good, rect: { x: 0, y: 0, width: 0, height: 1 } })[0]).toMatch(/rect/);
    // A hair over from rounding is not a fault.
    expect(walkinProblems({ ...good, rect: { x: 0.0125, y: 0, width: 0.9876, height: 1 } })).toEqual([]);
  });

  it("wants the words a reader is shown: a short label, a caption, and a credit", () => {
    expect(walkinProblems({ ...good, label: "" })[0]).toMatch(/label/);
    expect(walkinProblems({ ...good, label: "Step past the frame and on into the painting beyond" })[0]).toMatch(/label is 10 words/);
    expect(walkinProblems({ ...good, caption: undefined })[0]).toMatch(/caption/);
    expect(walkinProblems({ ...good, credit: " " })[0]).toMatch(/credit/);
  });
});

describe("readWalkin", () => {
  it("gives the entry of a plate that has a good one", () => {
    expect(readWalkin({ walkin: good })?.label).toBe("Step past the frame");
  });

  it("gives nothing for a plate without one, or with one that breaks a rule: the plate opens as it always did", () => {
    expect(readWalkin({})).toBeNull();
    expect(readWalkin({ walkin: { ...good, credit: "" } })).toBeNull();
  });
});
