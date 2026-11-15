import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { anchorPoint, blurDepth, cellTriangles, closePhases, edgeCells, foldThenFade, gridDepthAt, normaliseDepth, reliefDistance, sampleGrid, vertexPoint } from "./math.js";

const P = { D0: 3, near: 2.4, far: 15, coverageDeg: 110, widthM: 3.55, heightM: 2 };
const SPOTS: [number, number, number][] = [
  [0, 0, 0],
  [1, 1, 1],
  [0.5, 0.5, 0.3],
  [0.13, 0.82, 0.6],
  [0.9, 0.2, 0.05],
];

describe("reliefDistance", () => {
  it("runs from near at depth 0 to far at depth 1", () => {
    expect(reliefDistance(0, 2.4, 15)).toBeCloseTo(2.4);
    expect(reliefDistance(1, 2.4, 15)).toBeCloseTo(15);
  });
  it("interpolates in inverse distance, not in distance", () => {
    expect(reliefDistance(0.5, 2.4, 15)).toBeCloseTo(2 / (1 / 2.4 + 1 / 15));
  });
});

describe("vertexPoint", () => {
  it("is the flat canvas, at its real size and D0 away, when closed", () => {
    for (const [u, v, depth] of SPOTS) {
      const p = vertexPoint(u, v, depth, 0, 1, P);
      expect(p.x).toBeCloseTo((u - 0.5) * P.widthM);
      expect(p.y).toBeCloseTo((v - 0.5) * P.heightM);
      expect(p.z).toBeCloseTo(-P.D0);
    }
  });

  it("stays on the eye's ray through the flat canvas when depth is applied without the wrap", () => {
    for (const [u, v, depth] of SPOTS) {
      const flat = vertexPoint(u, v, depth, 0, 0, P);
      for (const open of [0.3, 1]) {
        const p = vertexPoint(u, v, depth, open, 0, P);
        expect(new Vector3().crossVectors(p, flat).length()).toBeLessThan(1e-9);
        expect(p.dot(flat)).toBeGreaterThan(0);
      }
    }
  });

  it("sits at the relief distance when fully open", () => {
    for (const [u, v, depth] of SPOTS) {
      for (const wrap of [0, 1]) {
        expect(vertexPoint(u, v, depth, 1, wrap, P).length()).toBeCloseTo(reliefDistance(depth, P.near, P.far));
      }
    }
  });

  it("wraps to the coverage angle when fully open", () => {
    const azimuth = (u: number): number => {
      const p = vertexPoint(u, 0.5, 0.5, 1, 1, P);
      return (Math.atan2(p.x, -p.z) * 180) / Math.PI;
    };
    expect(azimuth(0)).toBeCloseTo(-55);
    expect(azimuth(0.5)).toBeCloseTo(0);
    expect(azimuth(1)).toBeCloseTo(55);
  });

  it("keeps the picture's proportions on the cylinder", () => {
    const top = vertexPoint(0.5, 1, 0.5, 1, 1, P);
    const riseOverRadius = top.y / -top.z;
    expect(riseOverRadius).toBeCloseTo((0.5 * (110 * Math.PI) / 180) * (P.heightM / P.widthM));
  });

  it("grows steadily wider as it opens", () => {
    let last = 0;
    for (const open of [0, 0.25, 0.5, 0.75, 1]) {
      const p = vertexPoint(1, 0.5, 0.5, open, 1, P);
      const azimuth = Math.atan2(p.x, -p.z);
      expect(azimuth).toBeGreaterThan(last);
      last = azimuth;
    }
  });
});

describe("normaliseDepth", () => {
  it("maps white to far when the file says white is far", () => {
    expect(Array.from(normaliseDepth(new Uint16Array([0, 65535]), true))).toEqual([0, 1]);
  });
  it("maps white to near otherwise", () => {
    expect(Array.from(normaliseDepth(new Uint16Array([0, 65535]), false))).toEqual([1, 0]);
  });
});

describe("blurDepth", () => {
  it("leaves the map alone at radius 0", () => {
    const map = new Float32Array([0, 1, 0.5, 0.25]);
    expect(Array.from(blurDepth(map, 2, 2, 0))).toEqual(Array.from(map));
  });
  it("leaves a flat map flat", () => {
    const out = blurDepth(new Float32Array(25).fill(0.4), 5, 5, 2);
    for (const v of out) expect(v).toBeCloseTo(0.4);
  });
  it("spreads a spike without changing the average", () => {
    const map = new Float32Array(81);
    map[40] = 1;
    const out = blurDepth(map, 9, 9, 1.5);
    expect(out[40]).toBeLessThan(1);
    expect(out[41]).toBeGreaterThan(0);
    expect(out.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4);
  });
});

describe("sampleGrid", () => {
  it("reads the picture the right way up: the first grid row is the foot of the image", () => {
    // Image rows run top to bottom.
    const image = new Float32Array([0, 1, 0.5, 0.25]);
    expect(Array.from(sampleGrid(image, 2, 2, 1, 1))).toEqual([0.5, 0.25, 0, 1]);
  });
  it("interpolates between pixels", () => {
    const image = new Float32Array([0, 1]);
    expect(Array.from(sampleGrid(image, 2, 1, 4, 1).subarray(0, 5))).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});

describe("edgeCells", () => {
  // The flag for cell (i, j) is stored at that cell's first vertex, (i, j).
  it("flags exactly the cells that span a depth edge", () => {
    // Two rows of five vertices: near on the left, far on the right, the edge between columns 2 and 3.
    const row = [0, 0, 0, 1, 1];
    const flags = edgeCells(new Float32Array([...row, ...row]), 4, 1, 2.4, 15, 1.25);
    expect(Array.from(flags)).toEqual([0, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
  });
  it("flags nothing on a gentle slope", () => {
    const row = [0.5, 0.51, 0.52, 0.53, 0.54];
    const flags = edgeCells(new Float32Array([...row, ...row]), 4, 1, 2.4, 15, 1.25);
    expect(Math.max(...flags)).toBe(0);
  });
  it("uses the threshold it is given", () => {
    const row = [0, 0.1];
    const ratio = reliefDistance(0.1, 2.4, 15) / reliefDistance(0, 2.4, 15);
    const depths = new Float32Array([...row, ...row]);
    expect(Math.max(...edgeCells(depths, 1, 1, 2.4, 15, ratio + 0.01))).toBe(0);
    expect(Math.max(...edgeCells(depths, 1, 1, 2.4, 15, ratio - 0.01))).toBe(1);
  });
});

describe("cellTriangles", () => {
  it("ends both triangles of a cell on that cell's first vertex, which carries its flag", () => {
    const index = cellTriangles(2, 1);
    // Cell 0 has first vertex 0; cell 1 has first vertex 1. Three vertices per row.
    expect(Array.from(index)).toEqual([1, 4, 0, 4, 3, 0, 2, 5, 1, 5, 4, 1]);
  });
  it("gives every cell a last vertex no other cell uses", () => {
    const index = cellTriangles(5, 3);
    const lastOfCell = new Map<number, number>();
    for (let t = 0; t < index.length; t += 3) {
      const cell = Math.floor(t / 6);
      const last = index[t + 2];
      expect(lastOfCell.get(last) ?? cell).toBe(cell);
      lastOfCell.set(last, cell);
    }
    expect(lastOfCell.size).toBe(15);
  });
  it("winds every triangle the same way", () => {
    const cols = 3;
    const index = cellTriangles(cols, 2);
    const xy = (n: number): [number, number] => [n % (cols + 1), Math.floor(n / (cols + 1))];
    for (let t = 0; t < index.length; t += 3) {
      const [ax, ay] = xy(index[t]);
      const [bx, by] = xy(index[t + 1]);
      const [cx, cy] = xy(index[t + 2]);
      expect((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)).toBeGreaterThan(0);
    }
  });
});

describe("closePhases", () => {
  it("first folds the relief flat, then brings the canvas back to the page", () => {
    expect(closePhases(0, 3, 2)).toEqual({ open: 1, lift: 1 });
    expect(closePhases(0.3, 3, 2)).toEqual({ open: 0.5, lift: 1 });
    expect(closePhases(0.6, 3, 2)).toEqual({ open: 0, lift: 1 });
    expect(closePhases(0.8, 3, 2).lift).toBeCloseTo(0.5);
    expect(closePhases(1, 3, 2)).toEqual({ open: 0, lift: 0 });
  });
});

describe("gridDepthAt", () => {
  // A 2 x 1 grid: three vertices in the foot row, three in the head row.
  const grid = new Float32Array([0, 0.5, 1, 0.2, 0.2, 0.2]);
  it("returns a vertex's own depth at that vertex", () => {
    expect(gridDepthAt(grid, 2, 1, 0, 0)).toBe(0);
    expect(gridDepthAt(grid, 2, 1, 0.5, 0)).toBe(0.5);
    expect(gridDepthAt(grid, 2, 1, 1, 1)).toBeCloseTo(0.2);
  });
  it("blends between vertices", () => {
    expect(gridDepthAt(grid, 2, 1, 0.25, 0)).toBeCloseTo(0.25);
    expect(gridDepthAt(grid, 2, 1, 0.5, 0.5)).toBeCloseTo(0.35);
  });
  it("clamps a point outside the picture to its edge", () => {
    expect(gridDepthAt(grid, 2, 1, -2, 0)).toBe(0);
    expect(gridDepthAt(grid, 2, 1, 9, 0)).toBe(1);
  });
});

describe("anchorPoint", () => {
  const grid = new Float32Array([0, 0.5, 1, 0.2, 0.2, 0.2]);
  it("takes image coordinates, measured from the top left", () => {
    // v = 1 is the foot of the picture, which is the grid's first row.
    const foot = anchorPoint(1, 1, grid, 2, 1, 1, 1, P);
    expect(foot.length()).toBeCloseTo(reliefDistance(1, P.near, P.far));
    const head = anchorPoint(1, 0, grid, 2, 1, 1, 1, P);
    expect(head.length()).toBeCloseTo(reliefDistance(0.2, P.near, P.far));
    expect(head.y).toBeGreaterThan(foot.y);
  });
  it("is the same point the relief's vertices use", () => {
    const a = anchorPoint(0.5, 1, grid, 2, 1, 0.6, 1, P);
    const b = vertexPoint(0.5, 0, 0.5, 0.6, 1, P);
    expect(a.distanceTo(b)).toBeLessThan(1e-9);
  });
  it("is on the flat canvas when the plate is closed", () => {
    const p = anchorPoint(0.25, 0.5, grid, 2, 1, 0, 1, P);
    expect(p.z).toBeCloseTo(-P.D0);
    expect(p.x).toBeCloseTo(-0.25 * P.widthM);
  });
});

describe("foldThenFade", () => {
  it("folds first, at full light, then goes dark while flat", () => {
    expect(foldThenFade(0, 1.5, 0.7)).toEqual({ open: 1, light: 1 });
    expect(foldThenFade(0.75 / 2.2, 1.5, 0.7).open).toBeCloseTo(0.5);
    expect(foldThenFade(0.75 / 2.2, 1.5, 0.7).light).toBe(1);
    expect(foldThenFade(1.5 / 2.2, 1.5, 0.7).open).toBeCloseTo(0);
    expect(foldThenFade(1.5 / 2.2, 1.5, 0.7).light).toBeCloseTo(1);
    expect(foldThenFade(1.85 / 2.2, 1.5, 0.7).open).toBe(0);
    expect(foldThenFade(1.85 / 2.2, 1.5, 0.7).light).toBeCloseTo(0.5);
    expect(foldThenFade(1, 1.5, 0.7)).toEqual({ open: 0, light: 0 });
  });
  it("copes with a fold or a fade of no length", () => {
    expect(foldThenFade(0.5, 0, 1)).toEqual({ open: 0, light: 0.5 });
    expect(foldThenFade(1, 1, 0)).toEqual({ open: 0, light: 0 });
  });
});
