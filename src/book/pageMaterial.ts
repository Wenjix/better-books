import { FrontSide, ShaderMaterial, type Side, type Texture, Vector3 } from "three";

/**
 * Unlit paper. The page art is a canvas texture; this adds the one moving
 * part, a soft band of lamplight on the line being read. Moving the band is a
 * uniform change, so the page texture is never redrawn while the voice reads.
 */
export interface PageMaterial extends ShaderMaterial {
  uniforms: {
    map: { value: Texture };
    /** 1 mirrors the art left to right, for the back of the turning leaf. */
    uFlipX: { value: number };
    /** x: centre of the lit band, y: its half height (both in v, 0 at the foot of the page), z: strength 0 to 1. */
    uBand: { value: Vector3 };
    /** Lamp level, 1 at full brightness. */
    uLight: { value: number };
  };
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform float uFlipX;
  uniform vec3 uBand;
  uniform float uLight;
  varying vec2 vUv;

  // How far the rest of the page dims, and how far the lit line lifts, at full strength.
  const float DIM = 0.18;
  const float LIFT = 0.12;

  void main() {
    vec2 uv = vec2(mix(vUv.x, 1.0 - vUv.x, uFlipX), vUv.y);
    vec3 paper = texture2D(map, uv).rgb;
    float inBand = 1.0 - smoothstep(uBand.y, uBand.y * 1.5, abs(uv.y - uBand.x));
    float light = mix(1.0 - DIM * uBand.z, 1.0 + LIFT * uBand.z, inBand);
    gl_FragColor = vec4(paper * light * uLight, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createPageMaterial(
  map: Texture,
  options: { side?: Side; flipX?: boolean } = {},
): PageMaterial {
  return new ShaderMaterial({
    uniforms: {
      map: { value: map },
      uFlipX: { value: options.flipX ? 1 : 0 },
      uBand: { value: new Vector3(0.5, 0.02, 0) },
      uLight: { value: 1 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: options.side ?? FrontSide,
  }) as PageMaterial;
}

