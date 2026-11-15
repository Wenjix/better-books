import { GLSL3, Texture } from "three";
import { describe, expect, it } from "vitest";
import type { Plate } from "../content/content.js";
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
