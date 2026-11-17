import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Matrix4,
  MathUtils,
  Mesh,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { SEAT } from "../config.js";
import type { Plate } from "../content/content.js";
import { type PlateShape, plateShape } from "../content/rules.js";
import { TUNABLES, forcedTunables } from "../tunables.js";
import { GROUND_COLUMNS, readFoot } from "./ground.js";
import { WALKIN_GROW_LIMIT } from "../walkin/motion.js";
import { anchorPoint, blurDepth, cellTriangles, edgeCells, featherShare, normaliseDepth, sampleGrid } from "./math.js";
import { pickSurface } from "./pick.js";
import type { PlateScene } from "./scene.js";

/**
 * The plate as a sheet that can lift off the page, hang flat at its real
 * size, and open into depth.
 *
 * It is one mesh and one draw call. Two numbers move it:
 *   lift  0 on the page, 1 hanging flat in front of the viewer
 *   open  0 flat, 1 full relief wrapped round the viewer
 * Both are uniforms; the vertex shader does the rest. Nothing is rebuilt per
 * frame. The depth map is baked into two per-vertex numbers when the plate
 * loads, and again only if a tunable that shapes it changes.
 *
 * The geometry rule is in math.ts: a vertex only moves along the eye's ray.
 *
 * A plate with a walk-in can also play a clip over its picture. The clip has
 * no depth of its own, so while it plays the relief is smoothed away to an
 * even surface (which, by the rule above, moves nothing as seen from the
 * seat), and the canvas may grow a little about its middle.
 */

/** Quads across and down. 321 x 181 vertices is 58,101. */
const COLS = 320;
const ROWS = 180;

const VERTEX = /* glsl */ `
  attribute float aDepth; // 0 near .. 1 far
  attribute float aCut;   // 1 at the first vertex of a cell that spans a depth edge

  uniform vec3 uEye;       // the seat's eye point, world space
  uniform vec3 uCanvas;    // x: distance to the flat canvas, y: its width, z: its height
  uniform vec2 uInverse;   // 1 / near, 1 / far
  uniform float uCoverage; // radians
  uniform float uLift;
  uniform float uOpen;
  uniform float uDepthOnly;
  uniform mat4 uPage;      // unit square on the page, to world space
  uniform vec3 uCut;       // x: 1 to cut, y and z: eye travel over which the cut fades in
  uniform float uGrow;     // the canvas's size against its own: 1, or a little more while a clip plays
  uniform float uSmooth;   // 0 full relief, 1 the relief smoothed away to an even surface

  varying vec3 vUvw; // uv * w and w, where w is the distance from the seat
  // Not interpolated: each triangle takes this from its last vertex, which is
  // its cell's first vertex (see cellTriangles), so the cut is exact per cell.
  flat varying float vCut;

  void main() {
    vec2 c = uv - 0.5;
    // The canvas grown about its middle, which is straight ahead of the seat.
    vec2 g = c * uGrow;

    // The flat canvas, and the direction from the eye to this point of it.
    vec3 flatPoint = vec3(g.x * uCanvas.y, g.y * uCanvas.z, -uCanvas.x);
    float flatDistance = length(flatPoint);
    vec3 flatDirection = flatPoint / flatDistance;

    // The same picture on a cylinder round the viewer.
    float azimuth = g.x * uCoverage;
    float rise = g.y * uCoverage * uCanvas.z / uCanvas.y;
    vec3 wrapDirection = normalize(vec3(sin(azimuth), rise, -cos(azimuth)));

    float depthAmount = max(uOpen, uDepthOnly);
    float wrapAmount = uOpen * (1.0 - uDepthOnly);
    vec3 direction = normalize(mix(flatDirection, wrapDirection, wrapAmount));

    // Move along the ray only. Interpolating in 1 / distance keeps motion even on screen.
    // Smoothed away, every point hangs at the flat canvas's own distance: an even surface round the seat.
    float inverseRelief = mix(mix(uInverse.x, uInverse.y, aDepth), 1.0 / uCanvas.x, uSmooth);
    float inverseDistance = mix(1.0 / flatDistance, inverseRelief, depthAmount);
    vec3 hanging = uEye + direction / inverseDistance;

    // Texture the sheet as if the picture were projected from the seat. Weighting
    // by distance from the seat makes the paint land where it does on the flat
    // canvas, even inside a cell whose corners are at very different depths.
    float weight = 1.0 / inverseDistance;
    vUvw = vec3(uv * weight, weight);

    vec3 onPage = (uPage * vec4(c, 0.0, 1.0)).xyz;
    vec3 world = mix(onPage, hanging, uLift);

    // A depth edge cannot be seen from the seat. It opens up as the eye leaves it.
    vec3 eyeNow = -(transpose(mat3(viewMatrix)) * viewMatrix[3].xyz);
    float away = smoothstep(uCut.y, uCut.z, distance(eyeNow, uEye));
    vCut = aCut * uCut.x * away * depthAmount * uLift * (1.0 - uSmooth);

    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform float uOpacity;
  uniform float uLight;
  uniform float uOpen;
  uniform float uSmooth; // 0 full relief, 1 the relief smoothed away for a clip
  uniform vec3 uCanvas;  // x: distance to the flat canvas, y: its width, z: its height
  uniform vec3 uFeather; // x, y: the soft edge as shares of the picture; z: how bright the foot stays
  uniform vec3 uFoot[${GROUND_COLUMNS}]; // the colours the ground carries on with, along the foot
  uniform float uPulse;  // 0 to 1: a warm rim that says the sheet can be pinched
  uniform sampler2D uVideo; // the walk-in's clip, if one is playing
  uniform float uClip;   // 0 to 1: how much of the clip shows over the still picture
  uniform vec4 uRect;    // the part of the picture the clip covers: x, y from the foot, width, height
  varying vec3 vUvw;
  flat varying float vCut;

  // The ground's colour under a point of the foot: the same straight-line blend
  // between the same colours as the ground's own vertices make (ground.ts).
  vec3 footColour(float across) {
    float place = clamp(across, 0.0, 1.0) * ${(GROUND_COLUMNS - 1).toFixed(1)};
    int column = int(min(floor(place), ${(GROUND_COLUMNS - 2).toFixed(1)}));
    return mix(uFoot[column], uFoot[column + 1], place - float(column));
  }

  // A clip's colours arrive as they are stored, not yet made linear as the still picture's are.
  vec3 toLinear(vec3 stored) {
    return mix(stored / 12.92, pow((stored + 0.055) / 1.055, vec3(2.4)), step(0.04045, stored));
  }

  void main() {
    // At a depth edge, fall away to the dark room instead of smearing paint across the gap.
    if (vCut > 0.985) discard;
    vec2 at = vUvw.xy / vUvw.z;
    vec2 inFromEdge = min(at, 1.0 - at);
    vec3 paint = texture2D(map, at).rgb;
    if (uClip > 0.0) {
      // The clip lies where its first frame sat in the picture. What little of
      // the picture it does not cover goes dark as it comes, so no still strip
      // is left standing beside a moving one.
      vec2 inClip = (at - uRect.xy) / uRect.zw;
      vec2 fromSide = min(inClip, 1.0 - inClip);
      float within = smoothstep(0.0, 0.006, fromSide.x) * smoothstep(0.0, 0.006, fromSide.y);
      vec3 moving = toLinear(texture2D(uVideo, clamp(inClip, 0.0, 1.0)).rgb) * within;
      paint = mix(paint, moving, uClip);
    }
    paint *= 1.0 - smoothstep(0.0, 0.985, vCut);

    // The open canvas has no hard edge. The sides and the top fade into the
    // dark. The foot dissolves into the ground's colours and dims to the
    // ground's brightness, so at the edge itself the two are the same and
    // the ground carries on from there (ground.ts).
    float foot = smoothstep(0.0, max(uFeather.y, 0.0001), at.y);
    float sides = smoothstep(0.0, max(uFeather.x, 0.0001), inFromEdge.x);
    float head = smoothstep(0.0, max(uFeather.y, 0.0001), 1.0 - at.y);
    // During a walk-in there is no ground for the foot to meet, from the moment the relief starts to smooth
    // until it is back: the foot fades into the dark as the other edges do.
    float ground = 1.0 - max(uClip, uSmooth);
    vec3 soft = mix(footColour(at.x) * ground, paint, foot) * sides * head * mix(uFeather.z * ground, 1.0, foot);
    paint = mix(paint, soft, uOpen);

    // A sheet that can be pinched swells with warm light round its rim.
    float rim = 1.0 - smoothstep(0.0, 0.045, min(inFromEdge.x * uCanvas.y / uCanvas.z, inFromEdge.y));
    paint += vec3(1.0, 0.78, 0.46) * rim * rim * uPulse;

    gl_FragColor = vec4(paint * uLight, uOpacity);
    #include <colorspace_fragment>
  }
`;

export class Relief implements PlateScene {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly vertexCount = (COLS + 1) * (ROWS + 1);
  /** Real size of the canvas, metres. */
  readonly width: number;
  readonly height: number;
  /** Times the mesh was drawn since this was last read. For the stats overlay. */
  draws = 0;
  /**
   * The colours along the foot of the picture, one for each column of the
   * ground that carries on below the open canvas. Null if they could not be
   * read: then there is no ground, and the foot fades into the dark as the
   * other edges do.
   */
  readonly foot: Float32Array | null;

  private readonly depth: Float32Array | null;
  private readonly depthWidth: number = 0;
  private readonly depthHeight: number = 0;
  private baked = "";
  private opacity = 0;
  /** Depth at each vertex as last baked: what the surface on screen is made from. */
  private vertexDepth: Float32Array = new Float32Array(0);
  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly scratch = new Vector3();
  private readonly pickOrigin = new Vector3();

  /**
   * `arriving` is for a plate brought in during a dark moment: it starts
   * solid and unlit, and the caller raises the light. Otherwise the print
   * fades in on its page by itself. `foot` gives the colours along the foot
   * of the picture; left out, they are read from the picture itself.
   */
  constructor(private readonly plate: Plate, options: { arriving?: boolean; foot?: Float32Array | null } = {}) {
    const { meta } = plate;
    if (options.arriving) this.opacity = 1;
    this.foot = options.foot !== undefined ? options.foot : readFoot(plate.texture.image);
    this.width = meta.widthCm / 100;
    this.height = meta.heightCm / 100;

    if (plate.depth && meta.depth) {
      this.depth = normaliseDepth(plate.depth.data, meta.depth.whiteIsFar);
      this.depthWidth = plate.depth.width;
      this.depthHeight = plate.depth.height;
    } else {
      this.depth = null;
    }

    const across = COLS + 1;
    const positions = new Float32Array(this.vertexCount * 3);
    const uvs = new Float32Array(this.vertexCount * 2);
    for (let j = 0; j <= ROWS; j++) {
      for (let i = 0; i <= COLS; i++) {
        const n = j * across + i;
        positions.set([(i / COLS - 0.5) * this.width, (j / ROWS - 0.5) * this.height, 0], n * 3);
        uvs.set([i / COLS, j / ROWS], n * 2);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
    geometry.setAttribute("aDepth", new BufferAttribute(new Float32Array(this.vertexCount), 1));
    geometry.setAttribute("aCut", new BufferAttribute(new Float32Array(this.vertexCount), 1));
    geometry.setIndex(new BufferAttribute(cellTriangles(COLS, ROWS), 1));

    const material = new ShaderMaterial({
      // No glslVersion here, on purpose. Three.js already compiles a
      // ShaderMaterial as GLSL ES 3.00, which is what `flat` varyings and
      // `transpose` need, and it supplies `gl_FragColor` for it. Saying GLSL3
      // tells Three.js the shader declares its own output: it then leaves
      // `gl_FragColor` out, the fragment shader fails to compile, and the
      // plate is not drawn at all. relief.test.ts holds this together.
      uniforms: {
        map: { value: plate.texture },
        uEye: { value: new Vector3(0, SEAT.eyeHeight, 0) },
        uCanvas: { value: new Vector3() },
        uInverse: { value: new Vector2() },
        uCoverage: { value: 0 },
        uLift: { value: 0 },
        uOpen: { value: 0 },
        uDepthOnly: { value: 0 },
        uPage: { value: new Matrix4() },
        uCut: { value: new Vector3() },
        uOpacity: { value: this.opacity },
        uLight: { value: options.arriving ? 0 : 1 },
        uFeather: { value: new Vector3() },
        uFoot: { value: this.foot ?? new Float32Array(GROUND_COLUMNS * 3) },
        uPulse: { value: 0 },
        uVideo: { value: null as Texture | null },
        uClip: { value: 0 },
        uRect: { value: new Vector4(0, 0, 1, 1) },
        uGrow: { value: 1 },
        uSmooth: { value: 0 },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: DoubleSide,
      transparent: this.opacity < 1,
    });

    this.mesh = new Mesh(geometry, material);
    this.mesh.name = `relief-${plate.id}`;
    // The shader moves every vertex, so the geometry's own bounds mean nothing.
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = () => {
      this.draws += 1;
    };
    this.sync();
  }

  get lift(): number {
    return this.mesh.material.uniforms.uLift.value;
  }

  get open(): number {
    return this.mesh.material.uniforms.uOpen.value;
  }

  get light(): number {
    return this.mesh.material.uniforms.uLight.value;
  }

  /** This plate's own numbers where its meta.json sets them, the shared tunables where it does not. */
  get shape(): PlateShape {
    return plateShape(this.plate.meta, TUNABLES, forcedTunables());
  }

  /** How strongly the rim glows, 0 to 1. */
  get pulse(): number {
    return this.mesh.material.uniforms.uPulse.value;
  }

  /** Light the sheet's rim, to say it can be pinched: 0 none, 1 the most. The caller makes it swell. */
  setPulse(amount: number): void {
    this.mesh.material.uniforms.uPulse.value = Math.min(1, Math.max(0, amount));
  }

  /** 0 dark, 1 fully lit. */
  setLight(amount: number): void {
    this.mesh.material.uniforms.uLight.value = Math.min(1, Math.max(0, amount));
  }

  /** 0 on the page, 1 hanging flat at full size. */
  setLift(amount: number): void {
    this.mesh.material.uniforms.uLift.value = amount;
  }

  /** 0 flat, 1 full relief. */
  setOpen(amount: number): void {
    this.mesh.material.uniforms.uOpen.value = amount;
  }

  /** How much of a clip shows over the still picture, 0 to 1. */
  get clipShare(): number {
    return this.mesh.material.uniforms.uClip.value;
  }

  /** The canvas's size against its own: 1 unless a clip has grown it. */
  get growth(): number {
    return this.mesh.material.uniforms.uGrow.value;
  }

  /** How far the relief is smoothed away, 0 to 1. */
  get smooth(): number {
    return this.mesh.material.uniforms.uSmooth.value;
  }

  /**
   * The clip to play over the picture, and the part of the picture it covers:
   * shares of the picture, x from the left and y from the TOP, as in a plate's
   * meta.json. Null takes the clip away. The clip's texture is the caller's
   * to keep up to date and to free.
   */
  setClip(texture: Texture | null, rect: { x: number; y: number; width: number; height: number } = { x: 0, y: 0, width: 1, height: 1 }): void {
    const uniforms = this.mesh.material.uniforms;
    uniforms.uVideo.value = texture;
    // The shader counts up from the foot of the picture.
    uniforms.uRect.value.set(rect.x, 1 - rect.y - rect.height, rect.width, rect.height);
    if (!texture) uniforms.uClip.value = 0;
  }

  /** Show this much of the clip over the still picture: 0 none, 1 all. Nothing shows until there is a clip. */
  setClipShare(amount: number): void {
    const uniforms = this.mesh.material.uniforms;
    uniforms.uClip.value = uniforms.uVideo.value ? Math.min(1, Math.max(0, amount)) : 0;
  }

  /** The canvas's size against its own, about its middle: 1, or up to three tenths more while a clip plays. */
  setGrowth(factor: number): void {
    this.mesh.material.uniforms.uGrow.value = Math.min(1 + WALKIN_GROW_LIMIT, Math.max(1, factor));
  }

  /**
   * 0 full relief, 1 the relief smoothed away to an even surface at the flat
   * canvas's distance. A clip has no depth of its own, so it plays on that.
   * Seen from the seat the picture does not move: every point only slides
   * along its own line of sight. Notes, marks and the ground are placed on
   * the full relief at the canvas's own size; they are put away for as long
   * as this is above 0 (the ground follows it itself: see ground.ts).
   */
  setSmooth(amount: number): void {
    this.mesh.material.uniforms.uSmooth.value = Math.min(1, Math.max(0, amount));
  }

  /** Where the print sits on the page: the world matrix of a unit square there. */
  setPage(matrix: Matrix4): void {
    this.mesh.material.uniforms.uPage.value.copy(matrix);
  }

  /** Call every frame: follows the tunables, and fades the print in when it first appears. */
  update(dt: number): void {
    if (this.opacity < 1) {
      this.opacity = Math.min(1, this.opacity + dt / 1.2);
      this.mesh.material.uniforms.uOpacity.value = this.opacity;
      // Blend only while fading in; after that the sheet is solid and writes depth like anything else.
      this.mesh.material.transparent = this.opacity < 1;
    }
    this.sync();
  }

  /**
   * World position of a point of the picture, where the surface is right now.
   * `u` and `v` are image coordinates: u from the left, v from the top, 0 to 1.
   * This is the vertex shader's arithmetic, done once on the CPU.
   */
  anchor(u: number, v: number, out = new Vector3()): Vector3 {
    const t = TUNABLES;
    const uniforms = this.mesh.material.uniforms;
    const depthOnly = t.depthOnly ? 1 : 0;
    const depthAmount = Math.max(this.open, depthOnly);
    const wrapAmount = this.open * (1 - depthOnly);
    anchorPoint(
      u,
      v,
      this.vertexDepth,
      COLS,
      ROWS,
      depthAmount,
      depthAmount > 0 ? wrapAmount / depthAmount : 0,
      { ...this.shape, widthM: this.width, heightM: this.height },
      out,
    ).add(this.eye);
    if (this.lift < 1) {
      const onPage = this.scratch.set(u - 0.5, 0.5 - v, 0).applyMatrix4(uniforms.uPage.value);
      out.lerpVectors(onPage, out, this.lift);
    }
    return out;
  }

  pick(origin: Vector3, direction: Vector3): { u: number; v: number; position: Vector3 } | null {
    if (this.lift < 0.999) return null;
    const t = TUNABLES;
    const position = new Vector3();
    const hit = pickSurface(
      this.pickOrigin.copy(origin).sub(this.eye),
      direction,
      t.depthOnly ? 0 : this.open, // depth alone keeps the flat canvas's directions
      { ...this.shape, widthM: this.width, heightM: this.height },
      (u, v) => {
        this.anchor(u, v, position);
        return Math.hypot(position.x - this.eye.x, position.z - this.eye.z);
      },
    );
    return hit && { ...hit, position: this.anchor(hit.u, hit.v, position) };
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.plate.texture.dispose();
  }

  /** Push the tunables into the uniforms, and re-bake the depth if what shapes it changed. */
  private sync(): void {
    const t = TUNABLES;
    const shape = this.shape;
    const u = this.mesh.material.uniforms;
    u.uCanvas.value.set(shape.D0, this.width, this.height);
    u.uInverse.value.set(1 / shape.near, 1 / shape.far);
    u.uCoverage.value = MathUtils.degToRad(shape.coverageDeg);
    u.uDepthOnly.value = t.depthOnly ? 1 : 0;
    u.uCut.value.set(t.edgeMode === "cut" ? 1 : 0, t.cutFromM, Math.max(t.cutFullM, t.cutFromM + 1e-4));
    const feather = featherShare(t.edgeFeatherDeg, shape.coverageDeg, this.width, this.height);
    u.uFeather.value.set(feather.x, feather.y, this.foot ? Math.min(1, Math.max(0, t.groundGlow)) : 0);

    const recipe = `${t.blurPx}|${t.edgeThreshold}|${shape.near}|${shape.far}`;
    if (recipe !== this.baked) {
      this.baked = recipe;
      this.bake();
    }
  }

  /** Blur the depth map, read it at every vertex, and mark the depth edges. */
  private bake(): void {
    const geometry = this.mesh.geometry;
    const depthAttribute = geometry.getAttribute("aDepth") as BufferAttribute;
    const cutAttribute = geometry.getAttribute("aCut") as BufferAttribute;
    const t = TUNABLES;

    const perVertex = this.depth
      ? sampleGrid(blurDepth(this.depth, this.depthWidth, this.depthHeight, t.blurPx), this.depthWidth, this.depthHeight, COLS, ROWS)
      : new Float32Array(this.vertexCount).fill(0.5);
    const { near, far } = this.shape;
    if (this.depth && this.plate.meta.depth?.encoding === "depth") {
      // Shader, anchors, picking and edge cuts share disparity samples. Convert
      // linear depth after sampling, and repeat when the near/far range changes.
      for (let i = 0; i < perVertex.length; i++) {
        const depth = perVertex[i];
        perVertex[i] = (far * depth) / (near + (far - near) * depth);
      }
    }
    this.vertexDepth = perVertex;
    (depthAttribute.array as Float32Array).set(perVertex);
    (cutAttribute.array as Float32Array).set(edgeCells(perVertex, COLS, ROWS, near, far, t.edgeThreshold));
    depthAttribute.needsUpdate = true;
    cutAttribute.needsUpdate = true;
  }
}
