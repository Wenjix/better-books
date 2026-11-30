import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  FrontSide,
  Group,
  MathUtils,
  type Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  Vector3,
} from "three";
import { BOOK } from "../config.js";
import type { BookContent, PlateMeta } from "../content/content.js";
import type { Activatable } from "../experience/machine.js";
import { PinchTarget } from "../platform/pinch.js";
import { TUNABLES } from "../tunables.js";
import { bookPosition, bookQuaternion, leafColumns, pageMetrics, pagePoint } from "./geometry.js";
import type { Line } from "./layout.js";
import {
  type PageMargin,
  type TextPage,
  drawBlankPage,
  drawPageNotice,
  drawHalfTitlePage,
  drawPlateCaption,
  tippedMount,
  drawTextPage,
  drawTitlePage,
} from "./pageCanvas.js";
import { type PageMaterial, createPageMaterial } from "./pageMaterial.js";
import { LampLit, createGlow, createStand, standTop } from "./stand.js";

/**
 * The open book on its stand.
 *
 * Three sheets make the page turn:
 *   - the left page of the opening spread, which the turned leaf ends up covering;
 *   - the leaf that turns, with the title on its front and the chapter on its back;
 *   - the right page underneath it, which carries the plate.
 *
 * The plate itself is not drawn here. The book keeps a slot on the right page
 * that says where the print belongs; the relief (relief.ts) sits in that slot
 * until it lifts away.
 *
 * The book only draws and animates. The state machine decides when.
 */

const LEAF_COLUMNS = 28;
/** How far a pointed-at page lifts, as a share of the full turn. */
const HOVER_LIFT = 0.065;
/** The leaf rides this far above the sheets under it, metres. */
const LEAF_CLEARANCE = 0.001;
/** The print sits this far above its page, metres. */
const PRINT_CLEARANCE = 0.0006;

export interface BookActions {
  /** The right-hand page of the opening spread was pinched. */
  onTurn: () => void;
  /** The plate on the page was pinched. */
  onPlate: () => void;
  /** The plate did not arrive, and the line that says so was pinched. */
  onRetry: () => void;
  /** The book was pinched while the plate was open. */
  onClose: () => void;
}

function pageTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const unseen = (): MeshBasicMaterial =>
  new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

export class Book {
  readonly root = new Group();
  /** Pinch to turn the page. It covers the whole right-hand page. */
  readonly turnTarget: PinchTarget;
  /** Pinch to lift the plate. It covers the print. */
  readonly plateTarget: PinchTarget;
  /** Pinch to close the plate. It covers the whole open book. */
  readonly closeTarget: PinchTarget;
  /** Pinch to ask for the plate again. Live only while the page says the plate did not arrive. */
  readonly retryTarget: Activatable;

  private readonly notice: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly retry: PinchTarget;
  private missing = false;
  private retryWanted = false;

  private readonly m = pageMetrics();
  private readonly lit = new LampLit();
  private readonly pageMaterials: PageMaterial[] = [];
  private readonly textPage: TextPage;
  private readonly textTexture: CanvasTexture;
  private readonly textMaterial: PageMaterial;
  private readonly leafGeometry = new BufferGeometry();
  private readonly leftBase: Mesh;
  private readonly rightBase: Mesh;
  private readonly cornerGlow: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly closeGlow: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly openingTextures: Texture[] = [];
  private readonly titleMaterial: PageMaterial;
  private readonly handTitle: Texture;
  private eyeTitle?: Texture;
  private aimingWithEyes = false;
  /** A unit square placed where the print goes: its world matrix is the print's pose. */
  private readonly plateSlot = new Object3D();
  private caption: Mesh<PlaneGeometry, MeshBasicMaterial> | null = null;
  private readonly restPosition = bookPosition();
  private readonly restQuaternion = bookQuaternion();
  private readonly standTop = standTop(this.m.height);
  private readonly scratch = new Vector3();

  private turn = 0;
  private hovered = false;
  plateHovered = false;
  private lift = 0;
  private time = 0;
  private bandLine: number | null = null;
  /** The foot margin as last drawn on the chapter page: nothing, to begin with. */
  private marginDrawn = JSON.stringify(null);
  private closeHint = false;
  private fading: { material: MeshBasicMaterial; opacity: number }[] = [];

  constructor(private readonly content: BookContent, actions: BookActions, screenVerb?: "Click" | "Tap") {
    const { m } = this;
    const spread = 2 * pagePoint("right", m.width, 0).x;
    this.root.name = "book";
    this.root.position.copy(this.restPosition);
    this.root.quaternion.copy(this.restQuaternion);

    this.root.add(createStand(spread, m.height, this.lit));
    this.addCovers();

    // Left page of the opening spread.
    const halfTitle = pageTexture(drawHalfTitlePage(content));
    this.leftBase = this.addPage("left", this.paper(halfTitle));

    // Right page under the leaf: blank paper, with a slot for the plate.
    this.rightBase = this.addPage("right", this.paper(pageTexture(drawBlankPage("left"))));
    this.rightBase.visible = false;
    this.rightBase.add(this.plateSlot);

    // The leaf.
    this.handTitle = pageTexture(drawTitlePage(content, screenVerb));
    this.textPage = drawTextPage(content);
    this.textTexture = pageTexture(this.textPage.canvas);
    this.textMaterial = this.paper(this.textTexture, { side: BackSide, flipX: true });
    this.openingTextures.push(halfTitle, this.handTitle);
    this.titleMaterial = this.paper(this.handTitle, { side: FrontSide });
    this.buildLeaf(this.titleMaterial);

    // The glowing corner.
    this.cornerGlow = createGlow(3.4 * m.em, 3.4 * m.em, 0.22, true);
    const corner = pagePoint("right", m.width - m.em, -m.height / 2 + m.em);
    this.cornerGlow.position.set(corner.x, corner.y, corner.z + 0.006);
    this.cornerGlow.rotation.y = -MathUtils.degToRad(BOOK.openingDeg);
    this.root.add(this.cornerGlow);

    // Unseen sheets take the pinches, so each target is large and does not
    // move while what it stands for animates under the pointer.
    const turnSheet = new Mesh(new PlaneGeometry(m.width, m.height), unseen());
    turnSheet.name = "turn-target";
    this.place(turnSheet, "right", 0.004);
    this.root.add(turnSheet);
    this.turnTarget = new PinchTarget(turnSheet, {
      onPinch: actions.onTurn,
      onHover: (hovered) => {
        this.hovered = hovered;
      },
    });

    const plateSheet = new Mesh(new PlaneGeometry(1, 1), unseen());
    plateSheet.name = "plate-target";
    plateSheet.position.z = 0.003;
    this.plateSlot.add(plateSheet);
    this.plateTarget = new PinchTarget(plateSheet, { onPinch: actions.onPlate, onHover: hot => { this.plateHovered = hot; }, enabled: false });

    // Where the plate would be, if it cannot be had: one quiet line, and the page there takes a pinch.
    const words = drawPageNotice(["The plate did not arrive.", (screenVerb ?? "Pinch") + " here to try again."]);
    const column = -m.width / 2 + m.marginInner + m.measure / 2;
    this.notice = new Mesh(
      new PlaneGeometry(words.widthEm * m.em, words.heightEm * m.em),
      new MeshBasicMaterial({ map: pageTexture(words.canvas), transparent: true, opacity: 0.92, depthWrite: false }),
    );
    this.notice.name = "plate-notice";
    this.notice.position.set(column, 0, PRINT_CLEARANCE);
    this.notice.visible = false;
    this.rightBase.add(this.notice);
    const retrySheet = new Mesh(new PlaneGeometry(m.measure, m.height * 0.5), unseen());
    retrySheet.name = "retry-target";
    // In front of the plate's own target, which is still there when the plate is not.
    retrySheet.position.set(column, 0, 0.008);
    this.rightBase.add(retrySheet);
    this.retry = new PinchTarget(retrySheet, { onPinch: actions.onRetry, enabled: false });
    this.retryTarget = {
      setEnabled: (enabled: boolean): void => {
        this.retryWanted = enabled;
        this.retry.setEnabled(enabled && this.missing);
      },
    };

    const closeSheet = new Mesh(new PlaneGeometry(spread + 0.04, m.height + 0.04), unseen());
    closeSheet.name = "close-target";
    closeSheet.position.z = pagePoint("right", m.width, 0).z + 0.02;
    this.root.add(closeSheet);
    this.closeTarget = new PinchTarget(closeSheet, { onPinch: actions.onClose, enabled: false });

    // A soft light over the whole book, for when it waits at lap height to be closed.
    this.closeGlow = createGlow(spread * 1.25, m.height * 1.3, 0);
    this.closeGlow.position.z = closeSheet.position.z + 0.005;
    this.closeGlow.visible = false;
    this.root.add(this.closeGlow);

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

  setEyeAim(eyes: boolean): void {
    this.aimingWithEyes = eyes;
    if (this.turn > 0) return;
    if (eyes && !this.eyeTitle) {
      this.eyeTitle = pageTexture(drawTitlePage(this.content, undefined, true));
      this.openingTextures.push(this.eyeTitle);
    }
    this.titleMaterial.uniforms.map.value = (eyes && this.eyeTitle) || this.handTitle;
  }

  /** Release the opening spread's GPU textures once the leaf has turned. */
  releaseOpeningPages(): void {
    for (const texture of this.openingTextures) texture.dispose();
  }

  reopenTitle(): void {
    for (const texture of this.openingTextures) texture.needsUpdate = true;
    this.lift = 0;
    this.setTurn(0);
    this.setEyeAim(this.aimingWithEyes);
    this.setLowered(0);
    this.setLamp(1);
    this.setLine(null);
    this.setMargin(null);
    this.setPlateMissing(false);
    this.clearPlate();
    this.leftBase.visible = this.cornerGlow.visible = true;
    this.rightBase.visible = false;
  }

  /** Light a line of the chapter text, or pass null to let the light go. */
  setLine(index: number | null): void {
    this.bandLine = index;
  }

  /** Print the foot margin of the chapter page: the count, the readers, the bookplate. Null clears it. */
  setMargin(margin: PageMargin | null): void {
    // The page is one large picture. It is drawn again, and sent to the GPU again, only when its foot has really changed.
    const drawn = JSON.stringify(margin);
    if (drawn === this.marginDrawn) return;
    this.marginDrawn = drawn;
    this.textPage.setMargin(margin);
    this.textTexture.needsUpdate = true;
  }

  /**
   * Make room on the facing page for a plate: size the slot to the picture's
   * proportions and print the caption under it.
   */
  setPlate(meta: PlateMeta, tipped = false): void {
    this.clearPlate();
    const { m } = this;
    const width = m.measure;
    const height = (width * meta.heightCm) / meta.widthCm;
    const caption = drawPlateCaption(meta);
    const captionHeight = caption.heightEm * m.em;
    const gap = 0.9 * m.em;
    const top = (height + gap + captionHeight) / 2 + 0.6 * m.em;
    // Page-local frame: x runs from the spine (-width/2) to the outer edge.
    const x = -m.width / 2 + m.marginInner + m.measure / 2;

    this.plateSlot.position.set(x, top - height / 2, PRINT_CLEARANCE);
    this.plateSlot.scale.set(width, height, 1);

    const paper = tipped ? tippedMount(caption, height / m.em, gap / m.em) : caption;
    this.caption = new Mesh(
      new PlaneGeometry(paper.widthEm * m.em, paper.heightEm * m.em),
      this.lit.add(new MeshBasicMaterial({ map: pageTexture(paper.canvas), transparent: true, opacity: 0, depthWrite: false })),
    );
    const centre = tipped ? top - (height + gap + captionHeight) / 2 : top - height - gap - captionHeight / 2;
    this.caption.position.set(x, centre, tipped ? PRINT_CLEARANCE / 2 : PRINT_CLEARANCE);
    this.caption.pointerEvents = "none";
    this.rightBase.add(this.caption);
    this.fading.push({ material: this.caption.material, opacity: 0.92 });
  }

  /** Take the caption away again, when a plate is unloaded. */
  clearPlate(): void {
    if (!this.caption) return;
    this.lit.remove(this.caption.material);
    this.fading = this.fading.filter((fade) => fade.material !== this.caption?.material);
    this.caption.removeFromParent();
    this.caption.geometry.dispose();
    this.caption.material.map?.dispose();
    this.caption.material.dispose();
    this.caption = null;
  }

  /** Say on the page that the plate did not arrive, and let a pinch there ask again. False takes the line away. */
  setPlateMissing(missing: boolean): void {
    this.missing = missing;
    this.notice.visible = missing;
    this.retry.setEnabled(this.retryWanted && missing);
  }

  /** Whether the page is saying that the plate did not arrive. */
  get plateMissing(): boolean {
    return this.missing;
  }

  /** World matrix of a unit square lying where the print belongs on the page. */
  printMatrix(): Matrix4 {
    this.plateSlot.updateWorldMatrix(true, false);
    return this.plateSlot.matrixWorld;
  }

  /** 0 on its stand at reading height, 1 sunk towards the lap and lying flatter. */
  setLowered(amount: number): void {
    this.root.position.copy(this.restPosition);
    this.root.position.y -= TUNABLES.bookDropM * amount;
    this.root.quaternion
      .setFromAxisAngle(X_AXIS, -MathUtils.degToRad(TUNABLES.bookTiltDeg) * amount)
      .premultiply(this.restQuaternion);
  }

  /**
   * Where the top of the stand is, seen from `eye`, wherever the book is right
   * now: how far below straight ahead, in degrees, and how far away, in
   * metres. The ribbon rests just above it, at that distance.
   */
  standTopFrom(eye: Vector3): { dropDeg: number; distanceM: number } {
    this.root.updateWorldMatrix(true, false);
    const top = this.root.localToWorld(this.scratch.copy(this.standTop)).sub(eye);
    return { dropDeg: (-Math.atan2(top.y, Math.hypot(top.x, top.z)) * 180) / Math.PI, distanceM: top.length() };
  }

  /** Lamp level: 1 at full brightness. */
  setLamp(level: number): void {
    this.lit.set(level);
    for (const material of this.pageMaterials) material.uniforms.uLight.value = level;
  }

  /** A soft glow over the book, to say it can be pinched to close the plate. */
  setCloseHint(on: boolean): void {
    this.closeHint = on;
    this.closeGlow.visible = on;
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
      this.cornerGlow.material.opacity = this.hovered ? 0.5 : 0.16 + 0.12 * pulse;
    }

    if (this.closeGlow.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 1.7);
      const target = this.closeHint ? 0.16 + 0.1 * pulse : 0;
      const material = this.closeGlow.material;
      material.opacity += (target - material.opacity) * ease(3);
      if (!this.closeHint && material.opacity < 0.005) this.closeGlow.visible = false;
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

  private paper(texture: Texture, options?: Parameters<typeof createPageMaterial>[1]): PageMaterial {
    const material = createPageMaterial(texture, options);
    this.pageMaterials.push(material);
    return material;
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
    const board = this.lit.add(new MeshBasicMaterial({ color: 0x2c100d }));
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

const X_AXIS = new Vector3(1, 0, 0);
