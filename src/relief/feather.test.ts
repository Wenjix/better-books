import { Texture } from "three";
import { afterEach, describe, expect, it } from "vitest";
import type { Plate } from "../content/content.js";
import { TUNABLES, setTunable } from "../tunables.js";
import { GROUND_COLUMNS } from "./ground.js";
import { featherShare } from "./math.js";
import { Relief } from "./relief.js";

const plate = (): Plate => ({
  id: "t",
  meta: { id: "t", title: "T", artist: "A", year: 1843, image: "plate.jpg", widthCm: 355, heightCm: 200, scene: "relief" },
  texture: new Texture(),
  notes: [],
  depth: null,
  link: null,
  kind: "flat",
});

const RAD = Math.PI / 180;
const FOOT = new Float32Array(GROUND_COLUMNS * 3).fill(0.5);

/** Elevation of a point of the open canvas, degrees: the vertex shader's arithmetic for the wrap. */
const elevation = (fromMiddle: number, coverageDeg: number, widthM: number, heightM: number): number =>
  Math.atan(fromMiddle * coverageDeg * RAD * (heightM / widthM)) / RAD;

describe("featherShare", () => {
  it("is the soft edge as a share of the picture's width: degrees over the coverage", () => {
    expect(featherShare(5, 110, 3.55, 2).x).toBeCloseTo(5 / 110, 6);
    expect(featherShare(4, 78, 2.64, 2.1).x).toBeCloseTo(4 / 78, 6);
  });

  it.each([
    [5, 110, 3.55, 2],
    [5, 78, 2.64, 2.1],
    [3, 96, 3.55, 2],
  ])("spans about %i degrees up from the foot of a canvas that wraps to %i", (featherDeg, coverageDeg, widthM, heightM) => {
    const share = featherShare(featherDeg, coverageDeg, widthM, heightM);
    const spanned = elevation(0.5, coverageDeg, widthM, heightM) - elevation(0.5 - share.y, coverageDeg, widthM, heightM);
    expect(spanned).toBeGreaterThan(featherDeg * 0.9);
    expect(spanned).toBeLessThan(featherDeg * 1.15);
  });

  it("is nothing for no feather, and never more than half the picture", () => {
    expect(featherShare(0, 110, 3.55, 2)).toEqual({ x: 0, y: 0 });
    const wide = featherShare(400, 110, 3.55, 2);
    expect(wide.x).toBe(0.5);
    expect(wide.y).toBe(0.5);
  });
});

describe("the relief's soft edge and its pulse", () => {
  const before = { edgeFeatherDeg: TUNABLES.edgeFeatherDeg, groundGlow: TUNABLES.groundGlow };
  afterEach(() => {
    setTunable("edgeFeatherDeg", before.edgeFeatherDeg);
    setTunable("groundGlow", before.groundGlow);
  });

  it("hands the shader the feather for this plate's shape and the brightness the ground starts from", () => {
    setTunable("edgeFeatherDeg", 5);
    setTunable("groundGlow", 0.4);
    const relief = new Relief(plate(), { foot: FOOT });
    try {
      const feather = relief.mesh.material.uniforms.uFeather.value;
      const share = featherShare(5, relief.shape.coverageDeg, relief.width, relief.height);
      expect(feather.x).toBeCloseTo(share.x, 6);
      expect(feather.y).toBeCloseTo(share.y, 6);
      expect(feather.z).toBeCloseTo(0.4, 6);
    } finally {
      relief.dispose();
    }
  });

  it("hands the shader the ground's own colours, so the foot of the picture and the ground meet as one colour", () => {
    const relief = new Relief(plate(), { foot: FOOT });
    try {
      expect(relief.foot).toBe(FOOT);
      expect(relief.mesh.material.uniforms.uFoot.value).toBe(FOOT);
      expect(relief.mesh.material.fragmentShader).toContain(`uniform vec3 uFoot[${GROUND_COLUMNS}];`);
    } finally {
      relief.dispose();
    }
  });

  it("fades the foot into the dark like the other edges when the picture's colours cannot be read", () => {
    setTunable("groundGlow", 0.4);
    // No canvas here to read a picture with, as in a browser that refuses: there is no ground.
    const relief = new Relief(plate());
    try {
      expect(relief.foot).toBeNull();
      expect(relief.mesh.material.uniforms.uFeather.value.z).toBe(0);
      expect(relief.mesh.material.uniforms.uFoot.value).toHaveLength(GROUND_COLUMNS * 3);
    } finally {
      relief.dispose();
    }
  });

  it("follows the tunables while it runs, so the edge can be tuned from the address", () => {
    const relief = new Relief(plate(), { foot: FOOT });
    try {
      setTunable("edgeFeatherDeg", 2);
      setTunable("groundGlow", 0);
      relief.update(0);
      const feather = relief.mesh.material.uniforms.uFeather.value;
      expect(feather.x).toBeCloseTo(2 / relief.shape.coverageDeg, 6);
      expect(feather.z).toBe(0);
    } finally {
      relief.dispose();
    }
  });

  it("softens only the open canvas: the shader scales the feather by how far it has opened", () => {
    const relief = new Relief(plate());
    try {
      const fragment = relief.mesh.material.fragmentShader;
      expect(fragment).toMatch(/uniform float uOpen;/);
      // The soft-edged paint is blended in by how far the plate has opened: at 0 the picture is untouched.
      expect(fragment).toMatch(/paint = mix\(paint, soft, uOpen\);/);
    } finally {
      relief.dispose();
    }
  });

  it("starts with no pulse, and takes one between 0 and 1", () => {
    const relief = new Relief(plate());
    try {
      expect(relief.pulse).toBe(0);
      relief.setPulse(0.6);
      expect(relief.mesh.material.uniforms.uPulse.value).toBeCloseTo(0.6, 6);
      relief.setPulse(7);
      expect(relief.pulse).toBe(1);
      relief.setPulse(-1);
      expect(relief.pulse).toBe(0);
    } finally {
      relief.dispose();
    }
  });
});
