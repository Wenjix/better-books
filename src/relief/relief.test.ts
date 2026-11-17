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

describe("the walk-in's clip on the relief", () => {
  const clip = { x: 0.0125, y: 0, width: 0.975, height: 1 };

  it("shows none of a clip until there is one, and takes it away again whole", () => {
    const relief = new Relief(plate());
    try {
      relief.setClipShare(1);
      expect(relief.clipShare).toBe(0);
      relief.setClip(new Texture(), clip);
      relief.setClipShare(0.4);
      expect(relief.clipShare).toBeCloseTo(0.4, 9);
      relief.setClipShare(7);
      expect(relief.clipShare).toBe(1);
      relief.setClip(null);
      expect(relief.clipShare).toBe(0);
    } finally {
      relief.dispose();
    }
  });

  it("lays the clip where its first frame sat in the picture, which is measured from the top", () => {
    const relief = new Relief(plate());
    try {
      // A clip showing the lower right quarter: in the picture it starts half way across and half way down.
      relief.setClip(new Texture(), { x: 0.5, y: 0.5, width: 0.5, height: 0.5 });
      const rect = relief.mesh.material.uniforms.uRect.value;
      // The shader counts up from the foot: that quarter starts at the foot itself.
      expect([rect.x, rect.y, rect.z, rect.w]).toEqual([0.5, 0, 0.5, 0.5]);
    } finally {
      relief.dispose();
    }
  });

  it("lets the canvas grow by three tenths at the most, and never shrink", () => {
    const relief = new Relief(plate());
    try {
      const growth = (): number => relief.mesh.material.uniforms.uGrow.value;
      expect(growth()).toBe(1);
      relief.setGrowth(1.15);
      expect(growth()).toBeCloseTo(1.15, 9);
      relief.setGrowth(2);
      expect(growth()).toBeCloseTo(1.3, 9);
      relief.setGrowth(0.5);
      expect(growth()).toBe(1);
    } finally {
      relief.dispose();
    }
  });

  it("can smooth the relief away for the clip, which has no depth of its own, without moving the picture", () => {
    const p = plate();
    p.meta.depth = { file: "depth.png", bits: 16, whiteIsFar: true };
    p.depth = { width: 2, height: 2, data: new Uint16Array([0, 65535, 0, 65535]) };
    p.kind = "relief";
    const relief = new Relief(p);
    try {
      relief.setLift(1);
      relief.setOpen(1);
      expect(relief.smooth).toBe(0);
      relief.setSmooth(3);
      expect(relief.smooth).toBe(1);
      relief.setSmooth(-1);
      expect(relief.smooth).toBe(0);
    } finally {
      relief.dispose();
    }
  });

  it("says in its shaders what it promises: a clip, its place, the growth and the smoothing", () => {
    const material = new Relief(plate()).mesh.material;
    for (const name of ["uGrow", "uSmooth"]) expect(material.vertexShader).toContain(name);
    for (const name of ["uVideo", "uClip", "uRect"]) expect(material.fragmentShader).toContain(name);
    // Every uniform a shader names has a value behind it: a missing one draws nothing and says nothing.
    for (const name of ["uGrow", "uSmooth", "uVideo", "uClip", "uRect"]) expect(material.uniforms).toHaveProperty(name);
  });
});
