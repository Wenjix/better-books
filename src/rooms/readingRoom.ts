import { Mesh, MeshBasicMaterial, SphereGeometry, SRGBColorSpace, Texture } from "three";
import { SEAT } from "../config.js";
import { contentUrl } from "../content/content.js";
import { DEADLINES, withTimeout } from "../content/timeout.js";
import { BALLROOM, type RoomLibrary } from "./library.js";

/** Project the illustrated interior onto a room around the seat. Each sample
 * keeps its panoramic UV but meets a wall, the ceiling, or the actual floor.
 * A seated lean then shifts the parquet relative to the windows and book. */
function ballroomGeometry(): SphereGeometry {
  const geometry = new SphereGeometry(1, 48, 24).scale(-1, 1, 1).rotateY(-Math.PI * 0.82);
  const points = geometry.getAttribute("position");
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const scale = Math.min(5.5 / Math.abs(x), 4.5 / Math.abs(z), (y < 0 ? SEAT.eyeHeight : 3.5) / Math.abs(y));
    points.setXYZ(i, x * scale, y * scale, z * scale);
  }
  geometry.computeBoundingSphere();
  return geometry;
}

/** One unlit, non-interactive backdrop behind the solid book. */
export class ReadingRoom {
  readonly mesh = new Mesh(
    ballroomGeometry(),
    new MeshBasicMaterial({ color: 0x000000, depthWrite: false, toneMapped: false }),
  );
  image = new Image();
  status: "idle" | "loading" | "ready" | "unavailable" = "idle";
  private light = 0;
  private reveal = 1;

  constructor(readonly library: RoomLibrary, readonly passageRoom?: string) {
    this.mesh.name = "English Quay ballroom";
    this.mesh.position.y = SEAT.eyeHeight;
    this.mesh.renderOrder = -100;
    this.mesh.pointerEvents = "none";
    this.mesh.visible = false;
    if (this.offered) this.load();
  }

  get offered(): boolean { return this.passageRoom === BALLROOM || this.library.state !== "locked"; }

  load(): void {
    if (this.status === "loading" || this.status === "ready") return;
    this.status = "loading";
    const image = new Image();
    image.src = contentUrl("rooms/english-quay.webp");
    void withTimeout(image.decode(), DEADLINES.picture, "the ballroom panorama").then(() => {
      this.image = image;
      const texture = new Texture(image);
      texture.colorSpace = SRGBColorSpace;
      texture.needsUpdate = true;
      this.mesh.material.map = texture;
      this.mesh.material.needsUpdate = true;
      this.status = "ready";
    }, () => { this.status = "unavailable"; });
  }

  /** Share the book's existing lift and return timeline. */
  setLift(progress: number): void { this.reveal = 1 - progress; }

  update(dt: number): void {
    if (!this.reveal || this.status !== "ready") {
      this.mesh.visible = false;
      return;
    }
    const state = this.library.state;
    const target = state === "in-use" ? 0.96 : state === "locked" && this.passageRoom === BALLROOM ? 0.26 : 0;
    this.light += (target - this.light) * (1 - Math.exp(-3.5 * dt));
    const level = this.light * this.reveal;
    this.mesh.visible = level > 0.002;
    if (this.mesh.visible) this.mesh.material.color.setScalar(level);
  }
}
