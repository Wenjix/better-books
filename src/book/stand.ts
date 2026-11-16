import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";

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

/** The lamp sits this far above the top of the page and this far out from it, metres. */
const LAMP_RISE = 0.07;
const LAMP_FORWARD = 0.085;

/** The highest thing on the stand, in book space: the top of the lamp and the bright part of its glow. */
export function standTop(height: number): Vector3 {
  return new Vector3(0, height / 2 + LAMP_RISE + 0.03, LAMP_FORWARD);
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

  // The lamp: a shaded bar across the top of the stand, open towards the pages.
  const lamp = new Group();
  lamp.name = "lamp";
  lamp.position.set(0, height / 2 + LAMP_RISE, LAMP_FORWARD);

  const barLength = Math.min(0.42, spread * 0.7);
  const shade = new Mesh(
    new CylinderGeometry(0.016, 0.016, barLength, 20, 1, false),
    lit.add(new MeshBasicMaterial({ color: 0x241a0e })),
  );
  shade.rotation.z = Math.PI / 2;
  lamp.add(shade);

  const strip = new Mesh(
    new PlaneGeometry(barLength * 0.94, 0.014),
    lit.add(new MeshBasicMaterial({ color: 0xffdfae })),
  );
  strip.position.set(0, -0.0165, 0);
  strip.rotation.x = Math.PI / 2;
  lamp.add(strip);

  const glow = createGlow(barLength * 1.5, 0.16, 0.5);
  lit.add(glow.material, true);
  glow.position.set(0, -0.03, 0.004);
  lamp.add(glow);

  for (const side of [-1, 1]) {
    const arm = new Mesh(
      new BoxGeometry(0.008, 0.008, 0.1),
      lit.add(new MeshBasicMaterial({ color: 0x1c140b })),
    );
    arm.position.set(side * barLength * 0.42, height / 2 + 0.065, 0.036);
    stand.add(arm);
  }
  stand.add(lamp);

  return stand;
}
