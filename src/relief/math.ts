import { MathUtils, Vector3 } from "three";

/**
 * The relief's geometry, on the CPU.
 *
 * The vertex shader in relief.ts does this same arithmetic for every vertex,
 * every frame. It is written out here so that it can be tested, and so the
 * parts that only run once (blurring the depth map, finding depth edges) have
 * a home.
 *
 * The rule everything follows: a vertex only ever moves along the line from
 * the viewer's eye through its place on the flat canvas. From the seat, depth
 * therefore changes nothing; it shows only when the head moves, or in stereo.
 *
 * Points are relative to the eye: the eye is the origin, forward is -Z.
 */

export interface ReliefParams {
  /** Distance from the eye to the flat canvas, metres. */
  D0: number;
  /** Distances that depth 0 and depth 1 map to, metres. */
  near: number;
  far: number;
  /** Horizontal angle the open relief spans, degrees. */
  coverageDeg: number;
  /** Real size of the canvas, metres. */
  widthM: number;
  heightM: number;
}

/** Distance along the ray for a depth of 0 (near) to 1 (far). Interpolated in inverse distance. */
export function reliefDistance(depth: number, near: number, far: number): number {
  return 1 / (1 / near + (1 / far - 1 / near) * depth);
}

/**
 * Where a vertex is.
 * @param u,v   Image coordinates, 0 to 1, v up.
 * @param depth 0 near to 1 far.
 * @param open  0 flat canvas, 1 full relief.
 * @param wrap  1 to wrap round the viewer as it opens; 0 to apply depth alone.
 */
export function vertexPoint(
  u: number,
  v: number,
  depth: number,
  open: number,
  wrap: number,
  p: ReliefParams,
  out = new Vector3(),
): Vector3 {
  // The flat canvas: a plane D0 away, at its real size.
  const fx = (u - 0.5) * p.widthM;
  const fy = (v - 0.5) * p.heightM;
  const fz = -p.D0;
  const flatDistance = Math.hypot(fx, fy, fz);

  // The same picture on a cylinder round the viewer, spanning the coverage angle.
  const coverage = MathUtils.degToRad(p.coverageDeg);
  const azimuth = (u - 0.5) * coverage;
  const rise = ((v - 0.5) * coverage * p.heightM) / p.widthM;
  const cylinderLength = Math.hypot(1, rise);

  const w = open * wrap;
  out.set(
    MathUtils.lerp(fx / flatDistance, Math.sin(azimuth) / cylinderLength, w),
    MathUtils.lerp(fy / flatDistance, rise / cylinderLength, w),
    MathUtils.lerp(fz / flatDistance, -Math.cos(azimuth) / cylinderLength, w),
  ).normalize();

  const inverse = MathUtils.lerp(1 / flatDistance, 1 / reliefDistance(depth, p.near, p.far), open);
  return out.multiplyScalar(1 / inverse);
}

/** 16-bit depth to 0 (near) .. 1 (far). */
export function normaliseDepth(raw: Uint16Array, whiteIsFar: boolean): Float32Array {
  const out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    const white = raw[i] / 65535;
    out[i] = whiteIsFar ? white : 1 - white;
  }
  return out;
}

/** A light Gaussian blur, to take the noise out of a depth map. `radius` is in pixels; 0 does nothing. */
export function blurDepth(data: Float32Array, width: number, height: number, radius: number): Float32Array {
  if (radius <= 0) return data.slice();
  const reach = Math.max(1, Math.ceil(radius * 2));
  const kernel = new Float32Array(reach * 2 + 1);
  let total = 0;
  for (let i = -reach; i <= reach; i++) {
    kernel[i + reach] = Math.exp(-(i * i) / (2 * radius * radius));
    total += kernel[i + reach];
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= total;

  const pass = (source: Float32Array, stepX: number, stepY: number): Float32Array => {
    const out = new Float32Array(source.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let k = -reach; k <= reach; k++) {
          const sx = Math.min(width - 1, Math.max(0, x + k * stepX));
          const sy = Math.min(height - 1, Math.max(0, y + k * stepY));
          sum += source[sy * width + sx] * kernel[k + reach];
        }
        out[y * width + x] = sum;
      }
    }
    return out;
  };
  return pass(pass(data, 1, 0), 0, 1);
}

/**
 * Depth at each vertex of a `cols` by `rows` grid, read from an image whose
 * rows run from the top. The grid's first row is v = 0, the foot of the picture.
 */
export function sampleGrid(data: Float32Array, width: number, height: number, cols: number, rows: number): Float32Array {
  const out = new Float32Array((cols + 1) * (rows + 1));
  for (let j = 0; j <= rows; j++) {
    const y = (1 - j / rows) * (height - 1);
    const y0 = Math.floor(y);
    const y1 = Math.min(height - 1, y0 + 1);
    const ty = y - y0;
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols) * (width - 1);
      const x0 = Math.floor(x);
      const x1 = Math.min(width - 1, x0 + 1);
      const tx = x - x0;
      const top = data[y0 * width + x0] * (1 - tx) + data[y0 * width + x1] * tx;
      const bottom = data[y1 * width + x0] * (1 - tx) + data[y1 * width + x1] * tx;
      out[j * (cols + 1) + i] = top * (1 - ty) + bottom * ty;
    }
  }
  return out;
}

/**
 * Finds depth edges. A grid cell whose corners differ in distance by more than
 * `threshold` times would stretch into a smear when seen from the side. The
 * result has one slot per vertex; the flag for cell (i, j) is at the cell's
 * first vertex, (i, j), and is 1 for an edge cell, 0 otherwise.
 */
export function edgeCells(
  vertexDepth: Float32Array,
  cols: number,
  rows: number,
  near: number,
  far: number,
  threshold: number,
): Float32Array {
  const flags = new Float32Array(vertexDepth.length);
  const across = cols + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const first = j * across + i;
      let nearest = Infinity;
      let farthest = 0;
      for (const corner of [first, first + 1, first + across, first + across + 1]) {
        const distance = reliefDistance(vertexDepth[corner], near, far);
        nearest = Math.min(nearest, distance);
        farthest = Math.max(farthest, distance);
      }
      if (farthest > nearest * threshold) flags[first] = 1;
    }
  }
  return flags;
}

/**
 * Triangles for a `cols` by `rows` grid, two per cell, six indices per cell.
 * Both triangles of a cell end on the cell's first vertex. The GPU takes a
 * triangle's un-interpolated ("flat") values from its last vertex, so a value
 * stored at a cell's first vertex applies to exactly that cell.
 */
export function cellTriangles(cols: number, rows: number): Uint16Array {
  const index = new Uint16Array(cols * rows * 6);
  const across = cols + 1;
  let k = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * across + i;
      index.set([a + 1, a + across + 1, a, a + across + 1, a + across, a], k);
      k += 6;
    }
  }
  return index;
}

/**
 * Closing happens in two parts: the relief folds flat, then the canvas goes
 * back to the page. Given overall progress 0..1, returns how open and how
 * lifted the plate is, both before easing.
 */
export function closePhases(
  progress: number,
  closeSeconds: number,
  returnSeconds: number,
): { open: number; lift: number } {
  const elapsed = progress * (closeSeconds + returnSeconds);
  if (elapsed <= closeSeconds) {
    return { open: Math.max(0, 1 - elapsed / closeSeconds), lift: 1 };
  }
  return { open: 0, lift: Math.max(0, 1 - (elapsed - closeSeconds) / returnSeconds) };
}

/**
 * Leaving a plate happens in two parts: the relief folds flat, then the flat
 * canvas goes dark. Given overall progress 0..1, returns how open and how lit
 * the plate is, both before easing.
 */
export function foldThenFade(progress: number, foldSeconds: number, fadeSeconds: number): { open: number; light: number } {
  const elapsed = progress * (foldSeconds + fadeSeconds);
  if (elapsed < foldSeconds) return { open: 1 - elapsed / foldSeconds, light: 1 };
  return { open: 0, light: fadeSeconds > 0 ? Math.max(0, 1 - (elapsed - foldSeconds) / fadeSeconds) : 0 };
}

/** Ease in and out, gently at both ends. */
export function ease(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/**
 * Depth at a point of the picture, read from the per-vertex depths the relief
 * is drawn with, so it agrees with the surface on screen. `u` runs left to
 * right and `vUp` from the foot of the picture to its head.
 */
export function gridDepthAt(vertexDepth: Float32Array, cols: number, rows: number, u: number, vUp: number): number {
  const x = Math.min(1, Math.max(0, u)) * cols;
  const y = Math.min(1, Math.max(0, vUp)) * rows;
  const i = Math.min(cols - 1, Math.floor(x));
  const j = Math.min(rows - 1, Math.floor(y));
  const tx = x - i;
  const ty = y - j;
  const across = cols + 1;
  const a = vertexDepth[j * across + i];
  const b = vertexDepth[j * across + i + 1];
  const c = vertexDepth[(j + 1) * across + i];
  const d = vertexDepth[(j + 1) * across + i + 1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

/**
 * Where a point of the picture is in space, relative to the eye.
 *
 * `u` and `v` are image coordinates, as you would read them off the picture
 * in an image editor: u from the left edge, v from the TOP edge, both 0 to 1.
 * Notes and marks are stored this way.
 */
export function anchorPoint(
  u: number,
  v: number,
  vertexDepth: Float32Array,
  cols: number,
  rows: number,
  open: number,
  wrap: number,
  p: ReliefParams,
  out = new Vector3(),
): Vector3 {
  const vUp = 1 - v;
  return vertexPoint(u, vUp, gridDepthAt(vertexDepth, cols, rows, u, vUp), open, wrap, p, out);
}

/**
 * The soft edge of the open canvas, as shares of the picture: `x` in from the
 * left or right edge, `y` in from the top or the foot. `featherDeg` is how
 * many degrees of the view the edge fades over. Across, the canvas wraps
 * evenly, so that is degrees over the coverage. Up and down the wrap is not
 * even (see the vertex shader's `rise`), so the share is worked out at the edge.
 */
export function featherShare(featherDeg: number, coverageDeg: number, widthM: number, heightM: number): { x: number; y: number } {
  if (!(featherDeg > 0) || !(coverageDeg > 0)) return { x: 0, y: 0 };
  const perShare = MathUtils.degToRad(coverageDeg) * (heightM / widthM);
  const riseAtEdge = perShare / 2;
  const y = (MathUtils.degToRad(featherDeg) * (1 + riseAtEdge * riseAtEdge)) / perShare;
  return { x: Math.min(0.5, featherDeg / coverageDeg), y: Math.min(0.5, y) };
}
