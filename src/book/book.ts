import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  FrontSide,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
} from "three";
import { BOOK } from "../config.js";
import type { BookContent, Plate } from "../content/content.js";
import { PinchTarget } from "../platform/pinch.js";
import { bookPosition, bookQuaternion, leafColumns, pageMetrics, pagePoint } from "./geometry.js";
import type { Line } from "./layout.js";
import {
  type TextPage,
  drawBlankPage,
  drawHalfTitlePage,
  drawPlateCaption,
  drawTextPage,
  drawTitlePage,
} from "./pageCanvas.js";
import { type PageMaterial, createPageMaterial } from "./pageMaterial.js";
import { createGlow, createStand } from "./stand.js";

/**
 * The open book on its stand.
 *
 * Three sheets make the page turn:
 *   - the left page of the opening spread, which the turned leaf ends up covering;
 *   - the leaf that turns, with the title on its front and the chapter on its back;
 *   - the right page underneath it, which carries the plate.
 *
 * The book only draws and animates. The state machine decides when.
 */

const LEAF_COLUMNS = 28;
/** How far a pointed-at page lifts, as a share of the full turn. */
const HOVER_LIFT = 0.065;
/** The leaf rides this far above the sheets under it, metres. */
const LEAF_CLEARANCE = 0.001;

function pageTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export class Book {
  readonly root = new Group();
  /** Pinch this to turn the page. It covers the whole right-hand page. */
  readonly turnTarget: PinchTarget;

  private readonly m = pageMetrics();
  private readonly textPage: TextPage;
  private readonly textTexture: CanvasTexture;
  private readonly textMaterial: PageMaterial;
  private readonly leafGeometry = new BufferGeometry();
  private readonly leftBase: Mesh;
  private readonly rightBase: Mesh;
  private readonly cornerGlow: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly openingTextures: Texture[] = [];

  private turn = 0;
  private hovered = false;
  private lift = 0;
  private time = 0;
  private bandLine: number | null = null;
  private fading: { material: MeshBasicMaterial; opacity: number }[] = [];

  constructor(content: BookContent, onTurn: () => void) {
    const { m } = this;
    this.root.name = "book";
    this.root.position.copy(bookPosition());
    this.root.quaternion.copy(bookQuaternion());

    this.root.add(createStand(2 * pagePoint("right", m.width, 0).x, m.height));
    this.addCovers();

    // Left page of the opening spread.
    const halfTitle = pageTexture(drawHalfTitlePage(content));
    this.leftBase = this.addPage("left", createPageMaterial(halfTitle));

    // Right page under the leaf: blank paper until the plate is printed on it.
    this.rightBase = this.addPage("right", createPageMaterial(pageTexture(drawBlankPage("left"))));
    this.rightBase.visible = false;

    // The leaf.
    const title = pageTexture(drawTitlePage(content));
    this.textPage = drawTextPage(content);
    this.textTexture = pageTexture(this.textPage.canvas);
    this.textMaterial = createPageMaterial(this.textTexture, { side: BackSide, flipX: true });
    this.openingTextures.push(halfTitle, title);
    this.buildLeaf(createPageMaterial(title, { side: FrontSide }));

    // The glowing corner.
    this.cornerGlow = createGlow(0.11, 0.11, 0.6, true);
    const corner = pagePoint("right", m.width - 0.034, -m.height / 2 + 0.034);
    this.cornerGlow.position.set(corner.x, corner.y, corner.z + 0.006);
    this.cornerGlow.rotation.y = -MathUtils.degToRad(BOOK.openingDeg);
    this.root.add(this.cornerGlow);

    // An unseen sheet over the right page takes the pinch, so the target is
    // the whole page and does not move while the leaf lifts under the pointer.
    const proxy = new Mesh(
      new PlaneGeometry(m.width, m.height),
      new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    proxy.name = "turn-target";
    this.place(proxy, "right", 0.004);
    this.root.add(proxy);
    this.turnTarget = new PinchTarget(proxy, {
      onPinch: onTurn,
      onHover: (hovered) => {
        this.hovered = hovered;
      },
    });

    this.applyLeaf(0);
  }

  /** The text lines as typeset, with their word ranges. */
  get lines(): Line[] {
    return this.textPage.lines;
  }

  /** Position of the page turn, 0 (title showing) to 1 (chapter showing). */
  setTurn(progress: number): void {
    this.turn = progress;
    if (progress > 0) {
      this.rightBase.visible = true;
      this.cornerGlow.visible = false;
    }
    if (progress >= 1) this.leftBase.visible = false;
    this.applyLeaf(Math.max(progress, this.lift * HOVER_LIFT));
  }

  /** Free the two pages nobody will see again once the leaf has turned. */
  releaseOpeningPages(): void {
    for (const texture of this.openingTextures.splice(0)) texture.dispose();
  }

  /** Light a line of the chapter text, or pass null to let the light go. */
  setLine(index: number | null): void {
    this.bandLine = index;
  }

  /** Show how many readers left marks in the plate ahead. Null shows nothing. */
  setSealedCount(count: number | null): void {
    this.textPage.setSealedCount(count);
    this.textTexture.needsUpdate = true;
  }

  /** Print the plate on the facing page, with its caption. It fades in. */
  showPlate(plate: Plate): void {
    const { m } = this;
    const { meta } = plate;
    const width = m.measure;
    const height = (width * meta.heightCm) / meta.widthCm;
    const caption = drawPlateCaption(meta);
    const captionHeight = caption.heightEm * m.em;
    const gap = 0.9 * m.em;
    const top = (height + gap + captionHeight) / 2 + 0.6 * m.em;
    // Page-local frame: x runs from the spine (-width/2) to the outer edge.
    const x = -m.width / 2 + m.marginInner + m.measure / 2;

    const print = new Mesh(
      new PlaneGeometry(width, height),
      new MeshBasicMaterial({ map: plate.texture, transparent: true, opacity: 0 }),
    );
    print.name = "plate-print";
    print.position.set(x, top - height / 2, 0.0006);

    const label = new Mesh(
      new PlaneGeometry(width, captionHeight),
      new MeshBasicMaterial({ map: pageTexture(caption.canvas), transparent: true, opacity: 0, depthWrite: false }),
    );
    label.position.set(x, top - height - gap - captionHeight / 2, 0.0006);

    this.rightBase.add(print, label);
    this.fading.push({ material: print.material, opacity: 1 }, { material: label.material, opacity: 0.92 });
  }

  update(dt: number): void {
    this.time += dt;
    const ease = (rate: number): number => 1 - Math.exp(-dt * rate);

    // A pointed-at page lifts a little at its free edge.
    const liftTarget = this.hovered && this.turn === 0 ? 1 : 0;
    if (Math.abs(liftTarget - this.lift) > 0.001) {
      this.lift += (liftTarget - this.lift) * ease(9);
      if (this.turn === 0) this.applyLeaf(this.lift * HOVER_LIFT);
    }

    if (this.cornerGlow.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.2);
      this.cornerGlow.material.opacity = this.hovered ? 0.95 : 0.4 + 0.35 * pulse;
      this.cornerGlow.scale.setScalar(this.hovered ? 1.25 : 1 + 0.08 * pulse);
    }

    // The band of light slides to the line being read.
    const band = this.textMaterial.uniforms.uBand.value;
    const strengthTarget = this.bandLine === null ? 0 : 1;
    if (this.bandLine !== null) {
      const target = this.textPage.bands[Math.min(this.bandLine, this.textPage.bands.length - 1)];
      band.x = band.z < 0.02 ? target.centre : band.x + (target.centre - band.x) * ease(11);
      band.y = target.half;
    }
    band.z += (strengthTarget - band.z) * ease(4);

    for (const fade of this.fading) {
      fade.material.opacity = Math.min(fade.opacity, fade.material.opacity + dt / 1.2);
    }
    this.fading = this.fading.filter((fade) => fade.material.opacity < fade.opacity);
  }

  /** Put a page-sized sheet on a resting page. `raise` lifts it along the book's Z. */
  private place(mesh: Mesh, side: "left" | "right", raise = 0): void {
    const centre = pagePoint(side, this.m.width / 2, 0);
    mesh.position.set(centre.x, centre.y, centre.z + raise);
    const opening = MathUtils.degToRad(BOOK.openingDeg);
    mesh.rotation.y = side === "left" ? opening : -opening;
  }

  private addPage(side: "left" | "right", material: PageMaterial): Mesh {
    const page = new Mesh(new PlaneGeometry(this.m.width, this.m.height), material);
    page.name = `${side}-page`;
    this.place(page, side);
    this.root.add(page);
    return page;
  }

  private addCovers(): void {
    const { m } = this;
    const board = new MeshBasicMaterial({ color: 0x2c100d });
    for (const side of ["left", "right"] as const) {
      const cover = new Mesh(new PlaneGeometry(m.width + 0.014, m.height + 0.02), board);
      this.place(cover, side, -0.004);
      cover.position.x += side === "left" ? -0.005 : 0.005;
      this.root.add(cover);
    }
  }

  private buildLeaf(front: PageMaterial): void {
    const n = LEAF_COLUMNS + 1;
    const positions = new Float32Array(n * 2 * 3);
    const uvs = new Float32Array(n * 2 * 2);
    const index: number[] = [];
    for (let c = 0; c < n; c++) {
      const u = c / LEAF_COLUMNS;
      uvs.set([u, 0, u, 1], c * 4);
      if (c < LEAF_COLUMNS) {
        const a = c * 2; // bottom of this column; a + 1 is its top
        index.push(a, a + 2, a + 3, a, a + 3, a + 1);
      }
    }
    this.leafGeometry.setAttribute("position", new BufferAttribute(positions, 3));
    this.leafGeometry.setAttribute("uv", new BufferAttribute(uvs, 2));
    this.leafGeometry.setIndex(index);
    for (const material of [front, this.textMaterial]) {
      const face = new Mesh(this.leafGeometry, material);
      face.name = "leaf";
      // The leaf sweeps a wide arc; its bounds are not worth tracking.
      face.frustumCulled = false;
      this.root.add(face);
    }
  }

  private applyLeaf(progress: number): void {
    const columns = leafColumns(progress, LEAF_COLUMNS, this.m.width);
    const position = this.leafGeometry.getAttribute("position") as BufferAttribute;
    const half = this.m.height / 2;
    for (let c = 0; c <= LEAF_COLUMNS; c++) {
      const x = columns[c * 2];
      const z = columns[c * 2 + 1] + LEAF_CLEARANCE;
      position.setXYZ(c * 2, x, -half, z);
      position.setXYZ(c * 2 + 1, x, half, z);
    }
    position.needsUpdate = true;
  }
}
