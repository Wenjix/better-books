import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  LatheGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "three";
import { bookQuaternion } from "./geometry.js";

/**
 * The dark room's furniture: a reading stand and the lamp fixed to its top.
 * Nothing here is lit by real lights; every surface carries its own shading,
 * which costs almost nothing to draw.
 *
 * Built in book space (see geometry.ts): the book's spine is the Y axis.
 */

function gradientTexture(stops: [number, string][], vertical = true): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = vertical ? 4 : 256;
  canvas.height = vertical ? 256 : 4;
  const ctx = canvas.getContext("2d")!;
  const g = vertical ? ctx.createLinearGradient(0, 0, 0, 256) : ctx.createLinearGradient(0, 0, 256, 0);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function glowTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255, 214, 150, 1)");
  g.addColorStop(0.35, "rgba(255, 190, 110, 0.45)");
  g.addColorStop(1, "rgba(255, 170, 80, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * A soft warm blob that adds light: used for the lamp's glow and the page corner.
 * With `onTop` it ignores what is in front of it, so a lifting page cannot cut it in half.
 */
export function createGlow(
  width: number,
  height: number,
  opacity: number,
  onTop = false,
): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const glow = new Mesh(
    new PlaneGeometry(width, height),
    new MeshBasicMaterial({
      map: glowTexture(),
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      depthTest: !onTop,
    }),
  );
  if (onTop) glow.renderOrder = 10;
  return glow;
}

/** Unlit materials that should darken and brighten with the lamp. */
export class LampLit {
  private readonly entries: { material: MeshBasicMaterial; r: number; g: number; b: number; opacity: number; glow: boolean }[] = [];

  /** Register a material. A `glow` fades its opacity instead of its colour. */
  add<T extends MeshBasicMaterial>(material: T, glow = false): T {
    const { r, g, b } = material.color;
    this.entries.push({ material, r, g, b, opacity: material.opacity, glow });
    return material;
  }

  /** Forget a material that is being disposed. */
  remove(material: MeshBasicMaterial): void {
    const at = this.entries.findIndex((entry) => entry.material === material);
    if (at >= 0) this.entries.splice(at, 1);
  }

  /** 1 is the lamp at full brightness. */
  set(level: number): void {
    for (const e of this.entries) {
      if (e.glow) e.material.opacity = e.opacity * level;
      else e.material.color.setRGB(e.r * level, e.g * level, e.b * level);
    }
  }
}

/** Upper clearance above the two tapers, used to place the return ribbon. */
export function standTop(height: number): Vector3 {
  return new Vector3(0, height / 2 + 0.10, 0.085);
}

/** Spin the brass foot, drip cup, wax and flame from one small profile.
 * The baked side-light gives the curved metal a highlight without a shadow pass. */
function candleGeometry(): LatheGeometry {
  const brass = "#b49252", wax = "#fff0d3", flame = "#ffce78";
  const profile: [radius: number, height: number, colour: string][] = [
    [0, 0, brass], [0.019, 0, brass], [0.019, 0.003, brass], [0.010, 0.006, brass],
    [0.005, 0.009, brass], [0.004, 0.023, brass], [0.014, 0.027, brass], [0.017, 0.031, brass],
    [0.009, 0.032, brass], [0.007, 0.038, brass], [0.006, 0.038, wax],
    [0.005, 0.074, wax], [0.001, 0.075, "#59442c"], [0.003, 0.078, flame],
    [0.002, 0.083, "#ffebaf"], [0, 0.089, "#fff8d8"],
  ];
  const segments = 20;
  const geometry = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments);
  const colours: number[] = [];
  const colour = new Color();
  for (let i = 0; i <= segments; i++) {
    const light = 0.54 + 0.46 * Math.cos(i * 2 * Math.PI / segments - 0.5) ** 4;
    for (const [, y, ink] of profile) {
      colour.set(ink).multiplyScalar(y >= 0.075 ? 1 : light);
      colours.push(colour.r, colour.g, colour.b);
    }
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return geometry;
}

/**
 * @param spread Width of the open book, edge to edge, metres.
 * @param height Height of a page, metres.
 * @param lit    Everything the lamp lights is registered here.
 */
export function createStand(spread: number, height: number, lit: LampLit): Group {
  const stand = new Group();
  stand.name = "stand";

  const boardWidth = spread + 0.1;
  const boardHeight = height + 0.07;

  // The slope the book rests on: lamp-lit at the top, falling into the dark.
  const board = new Mesh(
    new PlaneGeometry(boardWidth, boardHeight),
    lit.add(new MeshBasicMaterial({ map: gradientTexture([[0, "#3a2414"], [0.55, "#22140b"], [1, "#0c0704"]]) })),
  );
  board.position.set(0, 0, -0.012);
  stand.add(board);

  const ledge = new Mesh(
    new BoxGeometry(boardWidth, 0.022, 0.05),
    lit.add(new MeshBasicMaterial({ color: 0x1a0f08 })),
  );
  ledge.position.set(0, -height / 2 - 0.02, 0.012);
  stand.add(ledge);

  const post = new Mesh(
    new BoxGeometry(0.07, 0.9, 0.05),
    lit.add(new MeshBasicMaterial({ map: gradientTexture([[0, "#1c1109"], [0.5, "#080503"], [1, "#000000"]]) })),
  );
  post.position.set(0, -height / 2 - 0.45, -0.045);
  stand.add(post);

  const candles = candleGeometry();
  const candleMaterial = lit.add(new MeshBasicMaterial({ vertexColors: true }));
  const halo = createGlow(0.052, 0.066, 0.28);
  lit.add(halo.material, true);
  for (const side of [-1, 1]) {
    const candle = new Mesh(candles, candleMaterial);
    candle.position.set(side * spread * 0.45, height / 2 + 0.006, -0.008);
    candle.quaternion.copy(bookQuaternion()).invert();
    const glow = halo.clone();
    glow.position.y = 0.08;
    candle.add(glow);
    stand.add(candle);
  }

  return stand;
}
