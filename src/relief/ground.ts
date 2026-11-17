import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from "three";
import { SEAT } from "../config.js";
import { TUNABLES } from "../tunables.js";
import { featherShare } from "./math.js";
import type { PlateScene } from "./scene.js";

/**
 * The ground below the open canvas.
 *
 * The wrapped canvas used to end in a hard arc with the dark room under it.
 * This carries the colours of the picture's foot on from that edge towards
 * the seat, dimmer than the paint and falling away to nothing, so the picture
 * seems to stand on something and the arc is not seen.
 *
 * It is one small unlit mesh with a colour at each vertex: no texture, no
 * blending, and nothing a pointer can hit. It follows the open plate: it is
 * as bright as the plate's light, and gone when the plate is not open.
 */

/** Vertices along the foot of the picture, and rows from there towards the seat. */
export const GROUND_COLUMNS = 49;
export const GROUND_ROWS = 9;
/** How far down the view the ground runs from the foot of the picture, degrees. */
const REACH_DEG = 28;
/** The ground never passes under the seat. */
const STEEPEST_DEG = -80;
/** The share of the picture's height, at its foot, whose colours the ground takes. */
const FOOT_SHARE = 0.06;
/**
 * How many times the colours are smoothed along the foot. Many: a ground is
 * broad patches of colour, and a column that kept one dark bush or one pale
 * stone would run towards the seat as a stripe.
 */
const SMOOTHING = 40;

const RAD = Math.PI / 180;
const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * One colour for each column of the ground, from a strip of pixels (RGBA, one
 * per column) taken along the foot of the picture. Returned in linear light,
 * which is what a vertex colour is, and smoothed along the strip `passes`
 * times so no column shows as a stripe.
 *
 * The relief's shader blends its foot into these same colours (see `uFoot`
 * there), so the picture and the ground are one colour where they meet.
 */
export function footColours(rgba: ArrayLike<number>, columns: number, passes = SMOOTHING): Float32Array {
  const colour = new Color();
  let colours = new Float32Array(columns * 3);
  for (let i = 0; i < columns; i++) {
    colour.setRGB(rgba[i * 4] / 255, rgba[i * 4 + 1] / 255, rgba[i * 4 + 2] / 255, SRGBColorSpace);
    colours.set([colour.r, colour.g, colour.b], i * 3);
  }
  for (let pass = 0; pass < passes; pass++) {
    const next = new Float32Array(colours.length);
    for (let i = 0; i < columns; i++) {
      const before = Math.max(0, i - 1);
      const after = Math.min(columns - 1, i + 1);
      for (let c = 0; c < 3; c++) {
        next[i * 3 + c] = 0.25 * colours[before * 3 + c] + 0.5 * colours[i * 3 + c] + 0.25 * colours[after * 3 + c];
      }
    }
    colours = next;
  }
  return colours;
}

/** How bright the ground is, from the foot of the picture (t = 0, full) to where it ends (t = 1, nothing). */
export function groundFall(t: number): number {
  const left = 1 - Math.min(1, Math.max(0, t));
  return left * left;
}

/**
 * A point of the ground, relative to the eye. `edge` is the point of the
 * picture's foot it runs from; `t` goes from 0 there to 1 where the ground
 * ends, `reachDeg` lower in the view. The ground keeps the edge's own
 * direction from the seat and soon settles onto one level plane at `planeY`.
 */
export function groundPoint(edge: Vector3, t: number, planeY: number, reachDeg: number, out = new Vector3()): Vector3 {
  const flat = Math.hypot(edge.x, edge.z);
  const edgeDistance = edge.length();
  const edgeElevation = Math.atan2(edge.y, flat);
  const elevation = Math.max(STEEPEST_DEG * RAD, edgeElevation - t * reachDeg * RAD);
  // On the plane the distance follows from the angle; near the picture it eases from the edge's own.
  // (A foot at or above the eye line has no ground below it to speak of: the sine is kept off zero.)
  const settle = smooth(t / 0.35);
  const onPlane = planeY / Math.min(-0.02, Math.sin(elevation));
  const distance = settle > 0 ? edgeDistance + (onPlane - edgeDistance) * settle : edgeDistance;
  const along = flat > 0 ? (distance * Math.cos(elevation)) / flat : 0;
  return out.set(edge.x * along, distance * Math.sin(elevation), edge.z * along);
}

/**
 * Read the colours along the foot of a picture. Null if the browser will not
 * give them (no canvas, or a picture it may not read): then there is no ground.
 */
export function readFoot(image: unknown, columns = GROUND_COLUMNS): Float32Array | null {
  try {
    const source = image as CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number };
    const width = source.naturalWidth || source.width;
    const height = source.naturalHeight || source.height;
    if (!(width > 0) || !(height > 0)) return null;
    const canvas = document.createElement("canvas");
    canvas.width = columns;
    canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const strip = Math.max(1, Math.round(height * FOOT_SHARE));
    ctx.drawImage(source, 0, height - strip, width, strip, 0, 0, columns, 1);
    return footColours(ctx.getImageData(0, 0, columns, 1).data, columns);
  } catch {
    return null;
  }
}

export class Ground {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;

  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly edges = Array.from({ length: GROUND_COLUMNS }, () => new Vector3());
  private readonly scratch = new Vector3();
  private posed = "";

  private tinted = "";

  /** `colours` is one linear colour for each column: see footColours. */
  constructor(private readonly scene: PlateScene, private readonly colours: Float32Array) {
    const count = GROUND_COLUMNS * GROUND_ROWS;
    const colour = new Float32Array(count * 3);
    const index: number[] = [];
    for (let row = 0; row < GROUND_ROWS - 1; row++) {
      for (let column = 0; column < GROUND_COLUMNS - 1; column++) {
        const a = row * GROUND_COLUMNS + column;
        const b = a + GROUND_COLUMNS;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("color", new BufferAttribute(colour, 3));
    geometry.setIndex(index);

    this.mesh = new Mesh(
      geometry,
      // Not tone-mapped, like the relief's own shader, so the two meet at the same colour.
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false }),
    );
    this.mesh.name = "ground";
    // It is re-posed whenever the plate moves; its bounds are not worth tracking.
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.tint();
  }

  /**
   * Colour every vertex: its column's colour, falling away towards the seat,
   * and fading out at the two sides over the same width as the picture's own
   * soft edge, so the ground has no hard side of its own either.
   */
  private tint(): void {
    const shape = this.scene.shape;
    const feather = featherShare(TUNABLES.edgeFeatherDeg, shape.coverageDeg, this.scene.width, this.scene.height).x;
    const key = `${feather}`;
    if (key === this.tinted) return;
    this.tinted = key;
    const colour = this.mesh.geometry.getAttribute("color") as BufferAttribute;
    for (let column = 0; column < GROUND_COLUMNS; column++) {
      const across = column / (GROUND_COLUMNS - 1);
      const side = feather > 0 ? smooth(Math.min(across, 1 - across) / feather) : 1;
      for (let row = 0; row < GROUND_ROWS; row++) {
        const level = groundFall(row / (GROUND_ROWS - 1)) * side;
        colour.setXYZ(
          row * GROUND_COLUMNS + column,
          this.colours[column * 3] * level,
          this.colours[column * 3 + 1] * level,
          this.colours[column * 3 + 2] * level,
        );
      }
    }
    colour.needsUpdate = true;
  }

  /** Call every frame, after the plate's own update: follow its foot, its light and how far it has opened. */
  update(): void {
    const scene = this.scene;
    // It arrives over the second half of the opening, and leaves as the plate folds.
    // During a walk-in the ground steps back: its colours are the still picture's, not the clip's, and it is
    // placed for the full relief at the canvas's own size, so it waits until the relief is back.
    const away = Math.max(scene.clipShare ?? 0, scene.smooth ?? 0);
    const level = Math.min(1, Math.max(0, TUNABLES.groundGlow)) * scene.light * smooth((scene.open - 0.5) / 0.5) * (1 - away);
    this.mesh.visible = scene.lift >= 0.999 && level > 0.002;
    if (!this.mesh.visible) return;
    this.mesh.material.color.setScalar(level);
    this.tint();

    const shape = scene.shape;
    const key = [scene.open, shape.coverageDeg, shape.near, shape.far, shape.D0, TUNABLES.depthOnly, TUNABLES.blurPx].join("|");
    if (key === this.posed) return;
    this.posed = key;

    // The foot of the picture as it stands now, and one level for the ground: the middle of that edge's heights.
    const heights: number[] = [];
    this.edges.forEach((edge, column) => {
      scene.anchor(column / (GROUND_COLUMNS - 1), 1, edge).sub(this.eye);
      heights.push(edge.y);
    });
    heights.sort((a, b) => a - b);
    const planeY = Math.min(-0.05, heights[Math.floor(heights.length / 2)]);

    const position = this.mesh.geometry.getAttribute("position") as BufferAttribute;
    for (let row = 0; row < GROUND_ROWS; row++) {
      const t = row / (GROUND_ROWS - 1);
      for (let column = 0; column < GROUND_COLUMNS; column++) {
        const point = groundPoint(this.edges[column], t, planeY, REACH_DEG, this.scratch).add(this.eye);
        position.setXYZ(row * GROUND_COLUMNS + column, point.x, point.y, point.z);
      }
    }
    position.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
