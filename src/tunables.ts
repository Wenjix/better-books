/**
 * The numbers worth tuning by eye, in one place.
 *
 * Edit a value here while `npm run dev` is running and it applies at once,
 * without a reload: the relief keeps its state. The same values can be moved
 * with sliders in the debug panel (add ?debug=1 to the URL).
 *
 * Every one of them can also be set from the URL by its own name, with no
 * rebuild: ?near=2.1&far=12&coverageDeg=96&openSeconds=3. That is how the
 * build is tuned on a headset. A number set that way wins over a plate's own.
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
  /** The open canvas has no hard edge: all four sides fade into the dark over this many degrees. 0 is a hard edge. */
  edgeFeatherDeg: 5,
  /**
   * Below the open canvas a dim ground carries the colours of the picture's foot on towards the seat.
   * This is how bright it is where it meets the picture, against the paint itself. 0 is no ground.
   */
  groundGlow: 0.4,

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
  /**
   * The ribbon rests just above the book, clear of the painting's figures. This is the lowest it may hang,
   * degrees below straight ahead: a smaller number lifts it up the view (14 puts it back over the painting).
   */
  ribbonDropDeg: 40,

  // --- The walk-in ----------------------------------------------------------
  /**
   * How much the canvas grows while a plate's walk-in clip plays, as a share of its size: 0.15 is fifteen
   * per cent. It may be anything from 0 (none) to 0.3; more than that is taken as 0.3.
   */
  walkinGrow: 0.15,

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
  /**
   * The list of six marks to pick from, each row a glyph and its words: a row's height, the spacing of the
   * rows' middles, the list's distance. The type never goes below the legibility floor, whatever the height.
   */
  pickerRowDeg: 2.9,
  pickerPitchDeg: 3.1,
  pickerDistanceM: 2,
  /** The list closes by itself after this long. */
  pickerSeconds: 6,

  // --- Sound ---------------------------------------------------------------
  gainMaster: 1,
  gainNarration: 1.0,
  /** The ambient bed at full opening, before it ducks under narration. */
  gainAmbient: 0.45,
  gainInterface: 0.5,
  /** The distant guns against the wind they sound through, and the lift, open and close swells against the small clicks. */
  gainGuns: 0.8,
  gainSwells: 0.7,
  /** Shortest and longest wait between distant guns, seconds. */
  gunMinSeconds: 5,
  gunMaxSeconds: 14,

  // --- The book, read once when it is built: set these from the URL ---------
  /** Reach to the book: metres from the eye to the middle of its spine. */
  bookDistanceM: 0.48,
  /** How far below the eye line the book sits, degrees. */
  bookPitchDeg: 24,
  /** Size of the page type: one em, in millimetres. The whole page scales with it. Keep it at or above 24 mm per metre of reach. */
  pageEmMm: 12.5,

  // --- The headset's picture ------------------------------------------------
  /** Size of the headset's framebuffer against its native size. Lower is faster and softer. Read when a session starts. */
  framebufferScale: 1,
  /** How strongly the edges of the view are drawn at lower resolution: 0 none, 1 the most. */
  foveation: 1,
  /**
   * Frames a second to ask the headset for when a session starts: 90, say. 0 leaves the headset's own choice.
   * Whatever the rate, a lower one (never below 72) is tried if frames keep arriving late: see platform/frameRate.ts.
   */
  targetFrameRate: 0,

  // --- Debug --------------------------------------------------------------
  /** Apply the relief's distances with no wrap, whatever state the plate is in. */
  depthOnly: false,
};

export type Tunables = typeof TUNABLES;

/** The tunables that are a choice between words, and the words. */
const CHOICES: Partial<Record<TunableKey, readonly string[]>> = { edgeMode: ["cut", "stretch"] };

/**
 * Read the tunables a URL sets, by name. A value of the wrong kind is refused
 * and named, never guessed at. Parameters that are not tunables are left alone.
 */
export function readTunables(search: string, defaults: Tunables): { values: Partial<Tunables>; refused: string[] } {
  const values: Record<string, unknown> = {};
  const refused: string[] = [];
  for (const [name, text] of new URLSearchParams(search)) {
    if (!Object.prototype.hasOwnProperty.call(defaults, name)) continue;
    const kind = typeof defaults[name as TunableKey];
    if (kind === "number") {
      const number = Number(text);
      if (text.trim() !== "" && Number.isFinite(number)) values[name] = number;
      else refused.push(name);
    } else if (kind === "boolean") {
      if (text === "1" || text === "true") values[name] = true;
      else if (text === "0" || text === "false") values[name] = false;
      else refused.push(name);
    } else if (CHOICES[name as TunableKey]?.includes(text)) {
      values[name] = text;
    } else {
      refused.push(name);
    }
  }
  return { values: values as Partial<Tunables>, refused };
}

const forced = new Set<string>();

/** The tunables that were set from the URL. A plate's own numbers give way to these. */
export function forcedTunables(): ReadonlySet<string> {
  return forced;
}

/** Apply the tunables a URL sets. Returns the names it took and the names it refused. */
export function applyUrlTunables(search: string): { applied: string[]; refused: string[] } {
  const { values, refused } = readTunables(search, TUNABLES);
  for (const [name, value] of Object.entries(values)) {
    (TUNABLES as Record<string, unknown>)[name] = value;
    forced.add(name);
  }
  if (Object.keys(values).length > 0) for (const listener of listeners) listener();
  return { applied: Object.keys(values), refused };
}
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
