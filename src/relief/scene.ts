import type { Matrix4, Vector3 } from "three";
import type { PlateShape } from "../content/rules.js";

/**
 * What the experience needs from whatever shows the inside of a plate.
 * The relief implements it; a flat canvas or a splat world would too.
 */
export interface PlateScene {
  /** Real size of the canvas, metres. */
  readonly width: number;
  readonly height: number;
  /** 0 on the page, 1 hanging flat at full size. */
  readonly lift: number;
  /** 0 flat, 1 fully open. */
  readonly open: number;
  /** 0 dark, 1 fully lit. A plate goes dark before it is taken away and comes up from dark when it arrives. */
  readonly light: number;
  /** How much of a clip is showing over the picture, 0 to 1, if this scene can play one. The ground steps back by as much. */
  readonly clipShare?: number;
  /** How far the relief is smoothed away for a clip, 0 to 1. The ground is placed for the full relief, so it steps back by this too. */
  readonly smooth?: number;
  /** How this plate hangs and opens right now: its own numbers over the shared tunables. */
  readonly shape: PlateShape;
  setLift(amount: number): void;
  setOpen(amount: number): void;
  setLight(amount: number): void;
  /** Where the print sits on the page: the world matrix of a unit square there. */
  setPage(matrix: Matrix4): void;
  update(dt: number): void;
  /**
   * World position of a point of the picture at the current lift and open
   * amounts. `u` and `v` are image coordinates: u from the left edge, v from
   * the top edge, both 0 to 1. Notes and marks are pinned with this.
   */
  anchor(u: number, v: number, out?: Vector3): Vector3;
  /**
   * Which point of the picture a pointer's ray lands on, and where that point
   * is on the real surface. Null when the ray misses, or the plate is moving.
   */
  pick(origin: Vector3, direction: Vector3): { u: number; v: number; position: Vector3 } | null;
  /** Free the textures and geometry. */
  dispose(): void;
}
