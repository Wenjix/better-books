/**
 * The numbers worth tuning by eye, in one place.
 *
 * Edit a value here while `npm run dev` is running and it applies at once,
 * without a reload: the relief keeps its state. The same values can be moved
 * with sliders in the debug panel (add ?debug to the URL).
 *
 * Layout that is fixed when the scene is built (the book, the page, the seat)
 * lives in config.ts instead.
 */
export const TUNABLES = {
  // --- The relief ---------------------------------------------------------
  /** Distance from the eye to the flat canvas, metres. */
  D0: 3.0,
  /** Distances that the nearest and farthest depth map to, metres. */
  near: 2.4,
  far: 15,
  /** Horizontal angle the open relief wraps to, degrees. */
  coverageDeg: 110,
  /** A grid cell whose corners differ in distance by more than this ratio is a depth edge. */
  edgeThreshold: 1.25,
  /** What to do at a depth edge: "cut" shows the dark room through it, "stretch" smears the paint across. */
  edgeMode: "cut" as "cut" | "stretch",
  /** Blur applied to the depth map before use, in depth-map pixels. 0 is none. */
  blurPx: 1.5,
  /**
   * Seen from the seat a depth edge is invisible, so nothing is cut there.
   * The cut fades in as the eye moves away from the seat, between these two
   * distances in metres. Each eye is already about 0.03 m off centre.
   */
  cutFromM: 0.004,
  cutFullM: 0.02,

  // --- The sequence, seconds ----------------------------------------------
  liftSeconds: 2.5,
  holdSeconds: 6,
  openSeconds: 4,
  closeSeconds: 3,
  returnSeconds: 2,

  // --- From one plate to the next, seconds ----------------------------------
  /** The open plate folds flat, goes dark, and the next comes up from dark, holds flat, then opens. */
  foldSeconds: 1.5,
  fadeSeconds: 0.7,
  linkHoldSeconds: 2,
  /** The ribbon to the next plate appears this long after a plate opens, or at once when a mark is left. */
  ribbonSeconds: 30,
  /** How far below straight ahead the ribbon hangs, degrees. */
  ribbonDropDeg: 14,

  // --- The room while the plate is up -------------------------------------
  /** Lamp brightness once the plate has lifted. 1 is full. */
  lampDim: 0.3,
  /** How far the book sinks towards the lap, metres, and how much flatter it lies, degrees. */
  bookDropM: 0.4,
  bookTiltDeg: 16,

  // --- Notes ---------------------------------------------------------------
  /** Hotspots wait this long after the plate has opened, so they do not compete with the reveal. */
  hotspotDelaySeconds: 3,
  /** The visible ring and the unseen area that takes the pinch, degrees across. Hand rays jitter. */
  hotspotRingDeg: 1.5,
  hotspotHitDeg: 4,
  /** A note closes by itself after this long. */
  noteSeconds: 8,
  /** Where the note panel hangs, and the widest it may be. */
  noteDistanceM: 2,
  noteMaxWidthDeg: 22,

  // --- Marks ---------------------------------------------------------------
  /** A mark's glyph, degrees across. Its reader's emblem sits beside it at half that. */
  markDeg: 1.5,
  /** Marks are never drawn closer together than this, degrees. */
  markApartDeg: 2,
  /** Pointing within this many degrees of a mark shows its label. */
  markHitDeg: 2,
  /** The row of six glyphs to pick from: each glyph's size, the spacing of their centres, the row's distance. */
  pickerGlyphDeg: 3.2,
  pickerPitchDeg: 4.2,
  pickerDistanceM: 2,
  /** The row closes by itself after this long. */
  pickerSeconds: 6,

  // --- Sound ---------------------------------------------------------------
  gainMaster: 1,
  gainNarration: 1.0,
  /** The ambient bed at full opening, before it ducks under narration. */
  gainAmbient: 0.35,
  gainInterface: 0.5,
  /** Shortest and longest wait between distant guns, seconds. */
  gunMinSeconds: 5,
  gunMaxSeconds: 14,

  // --- Debug --------------------------------------------------------------
  /** Apply the relief's distances with no wrap, whatever state the plate is in. */
  depthOnly: false,
};

export type Tunables = typeof TUNABLES;
export type TunableKey = keyof Tunables;

const listeners = new Set<() => void>();

/** Calls `listener` after any tunable changes. Returns a function that stops it. */
export function onTunablesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setTunable<K extends TunableKey>(key: K, value: Tunables[K]): void {
  TUNABLES[key] = value;
  for (const listener of listeners) listener();
}

// Hot reload: when this file is saved, copy the new values into the object
// everything already holds, instead of rebuilding the scene.
if (import.meta.hot) {
  import.meta.hot.accept((next) => {
    if (!next) return;
    Object.assign(TUNABLES, (next as unknown as { TUNABLES: Tunables }).TUNABLES);
    for (const listener of listeners) listener();
  });
}
