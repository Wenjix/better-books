import { Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { SEAT } from "../config.js";
import { TUNABLES, setTunable } from "../tunables.js";
import { GROUND_COLUMNS, GROUND_ROWS, Ground, footColours, groundFall, groundPoint } from "./ground.js";
import type { PlateScene } from "./scene.js";

const RAD = Math.PI / 180;
const elevationOf = (p: Vector3): number => Math.atan2(p.y, Math.hypot(p.x, p.z)) / RAD;
const azimuthOf = (p: Vector3): number => Math.atan2(p.x, -p.z) / RAD;

describe("footColours", () => {
  const strip = (colours: [number, number, number][]): Uint8ClampedArray =>
    new Uint8ClampedArray(colours.flatMap(([r, g, b]) => [r, g, b, 255]));

  it("gives one colour for each column, in linear light", () => {
    const colours = footColours(strip([[255, 255, 255], [0, 0, 0], [255, 255, 255], [0, 0, 0]]), 4, 0);
    expect(colours).toHaveLength(12);
    expect([...colours.subarray(0, 3)]).toEqual([1, 1, 1]);
    expect([...colours.subarray(3, 6)]).toEqual([0, 0, 0]);
  });

  it("turns sRGB bytes into linear light, so the ground matches the paint beside it", () => {
    // sRGB 188 is very nearly half the light of white.
    const colours = footColours(strip([[188, 188, 188]]), 1, 0);
    expect(colours[0]).toBeGreaterThan(0.49);
    expect(colours[0]).toBeLessThan(0.51);
  });

  it("smooths along the foot, so no column stands out as a stripe", () => {
    const sharp = footColours(strip([[0, 0, 0], [0, 0, 0], [255, 255, 255], [0, 0, 0], [0, 0, 0]]), 5, 0);
    const smooth = footColours(strip([[0, 0, 0], [0, 0, 0], [255, 255, 255], [0, 0, 0], [0, 0, 0]]), 5, 1);
    expect(sharp[6]).toBe(1);
    expect(smooth[6]).toBeLessThan(1);
    expect(smooth[3]).toBeGreaterThan(0);
    // Smoothing moves light about; it does not add or lose much.
    const total = (c: Float32Array): number => c[0] + c[3] + c[6] + c[9] + c[12];
    expect(total(smooth)).toBeCloseTo(total(sharp), 1);
  });

  it("smooths a great deal unless told otherwise: one dark bush does not run to the seat as a stripe", () => {
    const pixels: [number, number, number][] = Array.from({ length: 49 }, (_, i) => (i === 24 ? [0, 0, 0] : [160, 150, 90]));
    const colours = footColours(strip(pixels), 49);
    const around = colours[20 * 3];
    expect(colours[24 * 3]).toBeGreaterThan(around * 0.85);
  });

  it("keeps the colour of the picture, not only its brightness", () => {
    const colours = footColours(strip([[200, 120, 40]]), 1, 0);
    expect(colours[0]).toBeGreaterThan(colours[1]);
    expect(colours[1]).toBeGreaterThan(colours[2]);
  });
});

describe("groundFall", () => {
  it("is full at the foot of the picture and gone before the ground ends", () => {
    expect(groundFall(0)).toBe(1);
    expect(groundFall(1)).toBe(0);
    expect(groundFall(0.5)).toBeLessThan(0.5);
  });

  it("only ever darkens towards the seat", () => {
    for (let t = 0.05; t <= 1; t += 0.05) expect(groundFall(t)).toBeLessThanOrEqual(groundFall(t - 0.05));
  });
});

describe("groundPoint", () => {
  // A point on the foot of an open canvas: a little to the right, well below the eye line.
  const edge = new Vector3(0.6, -1.14, -2.03);
  const planeY = -1.2;

  it("starts exactly on the foot of the picture", () => {
    expect(groundPoint(edge, 0, planeY, 26).distanceTo(edge)).toBeLessThan(1e-9);
  });

  it("runs towards the seat in the same direction from it, sinking in the view", () => {
    const end = groundPoint(edge, 1, planeY, 26);
    expect(azimuthOf(end)).toBeCloseTo(azimuthOf(edge), 6);
    expect(elevationOf(end)).toBeCloseTo(elevationOf(edge) - 26, 6);
    expect(Math.hypot(end.x, end.z)).toBeLessThan(Math.hypot(edge.x, edge.z));
  });

  it("settles onto one level plane a little way in from the foot", () => {
    for (const t of [0.4, 0.6, 0.8, 1]) expect(groundPoint(edge, t, planeY, 26).y).toBeCloseTo(planeY, 6);
  });

  it("only ever sinks in the view as it comes towards the seat", () => {
    let last = elevationOf(groundPoint(edge, 0, planeY, 26));
    for (let t = 0.1; t <= 1.0001; t += 0.1) {
      const now = elevationOf(groundPoint(edge, t, planeY, 26));
      expect(now).toBeLessThan(last);
      last = now;
    }
  });

  it("never passes under the seat", () => {
    const steep = groundPoint(new Vector3(0, -2, -0.5), 1, -2, 60);
    expect(elevationOf(steep)).toBeGreaterThanOrEqual(-80.0001);
  });
});

describe("Ground", () => {
  const eye = new Vector3(0, SEAT.eyeHeight, 0);

  /** A plain cylinder for a scene: the foot of the picture is an arc below the eye line. */
  function scene(state: { open: number; light: number; lift: number; clip?: number; smooth?: number }): PlateScene {
    const anchor = (u: number, v: number, out = new Vector3()): Vector3 => {
      const az = (u - 0.5) * 110 * RAD;
      const el = (0.5 - v) * 56 * RAD * state.open;
      return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(2.4).add(eye);
    };
    return {
      width: 3.55,
      height: 2,
      get lift() {
        return state.lift;
      },
      get open() {
        return state.open;
      },
      get light() {
        return state.light;
      },
      get clipShare() {
        return state.clip ?? 0;
      },
      get smooth() {
        return state.smooth ?? 0;
      },
      shape: { D0: 3, near: 2.4, far: 15, coverageDeg: 110 },
      setLift: () => {},
      setOpen: () => {},
      setLight: () => {},
      setPage: () => {},
      update: () => {},
      anchor,
      pick: () => null,
      dispose: () => {},
    };
  }

  const colours = (): Float32Array => new Float32Array(GROUND_COLUMNS * 3).fill(0.5);
  const before = TUNABLES.groundGlow;
  afterEach(() => setTunable("groundGlow", before));

  it("joins the foot of the open picture: its first row lies along the picture's lower edge", () => {
    const state = { open: 1, light: 1, lift: 1 };
    const plateScene = scene(state);
    const ground = new Ground(plateScene, colours());
    ground.update();
    const position = ground.mesh.geometry.getAttribute("position");
    for (const column of [0, 7, GROUND_COLUMNS - 1]) {
      const u = column / (GROUND_COLUMNS - 1);
      const edge = plateScene.anchor(u, 1);
      const at = new Vector3(position.getX(column), position.getY(column), position.getZ(column));
      expect(at.distanceTo(edge)).toBeLessThan(1e-4);
    }
    ground.dispose();
  });

  it("has a row for every step towards the seat, each lower in the view than the last", () => {
    const ground = new Ground(scene({ open: 1, light: 1, lift: 1 }), colours());
    ground.update();
    const position = ground.mesh.geometry.getAttribute("position");
    expect(position.count).toBe(GROUND_COLUMNS * GROUND_ROWS);
    const column = 5;
    let last = Number.POSITIVE_INFINITY;
    for (let row = 0; row < GROUND_ROWS; row++) {
      const n = row * GROUND_COLUMNS + column;
      const el = elevationOf(new Vector3(position.getX(n), position.getY(n), position.getZ(n)).sub(eye));
      expect(el).toBeLessThan(last);
      last = el;
    }
    ground.dispose();
  });

  it("is dark where it ends, so it has no edge of its own", () => {
    const ground = new Ground(scene({ open: 1, light: 1, lift: 1 }), colours());
    const colour = ground.mesh.geometry.getAttribute("color");
    const lastRow = (GROUND_ROWS - 1) * GROUND_COLUMNS;
    for (let column = 0; column < GROUND_COLUMNS; column++) expect(colour.getX(lastRow + column)).toBe(0);
    expect(colour.getX(Math.floor(GROUND_COLUMNS / 2))).toBeCloseTo(0.5, 6);
    ground.dispose();
  });

  it("fades out at its two sides, as the picture above it does, and not in between", () => {
    const ground = new Ground(scene({ open: 1, light: 1, lift: 1 }), colours());
    const colour = ground.mesh.geometry.getAttribute("color");
    expect(colour.getX(0)).toBe(0);
    expect(colour.getX(GROUND_COLUMNS - 1)).toBe(0);
    // Five degrees of a 110 degree canvas is a little over two columns of 49.
    expect(colour.getX(1)).toBeGreaterThan(0);
    expect(colour.getX(1)).toBeLessThan(0.5);
    for (let column = 3; column < GROUND_COLUMNS - 3; column++) expect(colour.getX(column)).toBeCloseTo(0.5, 6);
    ground.dispose();
  });

  it("has a hard side again if the soft edge is switched off", () => {
    const before = TUNABLES.edgeFeatherDeg;
    setTunable("edgeFeatherDeg", 0);
    try {
      const ground = new Ground(scene({ open: 1, light: 1, lift: 1 }), colours());
      expect(ground.mesh.geometry.getAttribute("color").getX(0)).toBeCloseTo(0.5, 6);
      ground.dispose();
    } finally {
      setTunable("edgeFeatherDeg", before);
    }
  });

  it("is there only while the plate is open, and as bright as the plate's light", () => {
    setTunable("groundGlow", 0.4);
    const state = { open: 0, light: 1, lift: 1 };
    const ground = new Ground(scene(state), colours());
    ground.update();
    expect(ground.mesh.visible).toBe(false);

    state.open = 1;
    ground.update();
    expect(ground.mesh.visible).toBe(true);
    expect(ground.mesh.material.color.r).toBeCloseTo(0.4, 6);

    state.light = 0.5;
    ground.update();
    expect(ground.mesh.material.color.r).toBeCloseTo(0.2, 6);

    state.light = 0;
    ground.update();
    expect(ground.mesh.visible).toBe(false);
    ground.dispose();
  });

  it("steps back while a clip plays over the picture: its colours are the still picture's, not the clip's", () => {
    setTunable("groundGlow", 0.4);
    const state = { open: 1, light: 1, lift: 1, clip: 0 };
    const ground = new Ground(scene(state), colours());
    ground.update();
    expect(ground.mesh.material.color.r).toBeCloseTo(0.4, 6);

    state.clip = 0.5;
    ground.update();
    expect(ground.mesh.material.color.r).toBeCloseTo(0.2, 6);

    state.clip = 1;
    ground.update();
    expect(ground.mesh.visible).toBe(false);

    state.clip = 0;
    ground.update();
    expect(ground.mesh.visible).toBe(true);
    ground.dispose();
  });

  it("stays back for as long as the relief is smoothed away, clip or no clip: it is placed for the full relief", () => {
    setTunable("groundGlow", 0.4);
    const state = { open: 1, light: 1, lift: 1, clip: 0, smooth: 1 };
    const ground = new Ground(scene(state), colours());
    // Stepping back from the walk-in: the clip has gone, but the relief has not come back yet.
    ground.update();
    expect(ground.mesh.visible).toBe(false);

    state.smooth = 0.5;
    ground.update();
    expect(ground.mesh.material.color.r).toBeCloseTo(0.2, 6);

    state.smooth = 0;
    ground.update();
    expect(ground.mesh.material.color.r).toBeCloseTo(0.4, 6);
    ground.dispose();
  });

  it("stays away while the plate is on its page or lifting", () => {
    const state = { open: 1, light: 1, lift: 0.5 };
    const ground = new Ground(scene(state), colours());
    ground.update();
    expect(ground.mesh.visible).toBe(false);
    ground.dispose();
  });

  it("can be switched off: a glow of 0 draws nothing", () => {
    setTunable("groundGlow", 0);
    const ground = new Ground(scene({ open: 1, light: 1, lift: 1 }), colours());
    ground.update();
    expect(ground.mesh.visible).toBe(false);
    ground.dispose();
  });
});
