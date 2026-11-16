import { GLSL3, Texture } from "three";
import { describe, expect, it } from "vitest";
import type { Plate } from "../content/content.js";
import { Relief } from "./relief.js";
import { reliefDistance } from "./math.js";

const plate = (): Plate => ({
  id: "t",
  meta: { id: "t", title: "T", artist: "A", year: 1843, image: "plate.jpg", widthCm: 355, heightCm: 200, scene: "relief" },
  texture: new Texture(),
  notes: [],
  depth: null,
  link: null,
  kind: "flat",
});

describe("plate depth encoding", () => {
  const value = 32768 / 65535;
  const withDepth = (encoding?: "depth" | "disparity", whiteIsFar = true): Plate => {
    const p = plate();
    p.meta.depth = { file: "depth.png", bits: 16, whiteIsFar, encoding };
    p.meta.near = 2;
    p.meta.far = 10;
    p.depth = { width: 2, height: 2, data: new Uint16Array(4).fill(32768) };
    p.kind = "relief";
    return p;
  };

  it.each([true, false])("maps linear depth to distance in the shader and anchors (whiteIsFar=%s)", (whiteIsFar) => {
    const p = withDepth("depth", whiteIsFar);
    const relief = new Relief(p);
    relief.setLift(1);
    relief.setOpen(1);
    const sample = whiteIsFar ? value : 1 - value;
    const check = (near: number, far: number): void => {
      const expected = near + sample * (far - near);
      const baked = relief.mesh.geometry.getAttribute("aDepth").getX(0);
      expect(reliefDistance(baked, near, far)).toBeCloseTo(expected, 4);
      expect(-relief.anchor(0.5, 0.5).z).toBeCloseTo(expected, 4);
    };
    try {
      check(2, 10);
      p.meta.near = 3;
      p.meta.far = 12;
      relief.update(0);
      check(3, 12);
    } finally {
      relief.dispose();
    }
  });

  it.each([undefined, "disparity"] as const)("preserves the inverse-distance mapping for %s encoding", (encoding) => {
    const relief = new Relief(withDepth(encoding));
    relief.setLift(1);
    relief.setOpen(1);
    try {
      expect(-relief.anchor(0.5, 0.5).z).toBeCloseTo(1 / ((1 - value) / 2 + value / 10), 4);
    } finally {
      relief.dispose();
    }
  });
});

describe("the relief's shaders", () => {
  // Three.js writes `gl_FragColor` and `texture2D` into a ShaderMaterial for
  // us, as GLSL ES 3.00, unless the material says it is GLSL3 itself. Then it
  // writes neither, and a shader that still uses them does not compile: the
  // plate is simply not drawn. No unit test can compile a shader, so this
  // holds the two halves of that bargain together instead.
  it("leaves the output to Three.js, or declares its own: never half of each", () => {
    const material = new Relief(plate()).mesh.material;
    const usesBuiltIn = /gl_FragColor/.test(material.fragmentShader);
    const declaresOwn = /\bout\s+(highp\s+)?vec4\b/.test(material.fragmentShader);
    if (material.glslVersion === GLSL3) {
      expect(usesBuiltIn).toBe(false);
      expect(declaresOwn).toBe(true);
    } else {
      expect(usesBuiltIn).toBe(true);
      expect(declaresOwn).toBe(false);
    }
  });
});
