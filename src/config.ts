// Layout that is fixed when the scene is built. The numbers worth tuning by
// eye are in tunables.ts; three of the book's are read from there, so that
// its reach and its type size can be set from the URL in a headset session.
import { TUNABLES } from "./tunables.js";

/** The seated viewer. The world is laid out around this eye point, facing -Z. */
export const SEAT = {
  /** World height of the seated eye point, in metres. The value is arbitrary; everything is placed relative to it. */
  eyeHeight: 1.2,
};

/** Where the open book rests, relative to the eye. */
export const BOOK = {
  /** Metres from the eye to the middle of the spine. Tunable: bookDistanceM. */
  get distance(): number {
    return TUNABLES.bookDistanceM;
  },
  /** How far below the eye line the middle of the spine sits, degrees. Tunable: bookPitchDeg. */
  get pitchDownDeg(): number {
    return TUNABLES.bookPitchDeg;
  },
  /** How far each page is raised from flat, towards the reader, degrees. */
  openingDeg: 18,
};

/** The printed page. Lengths are in ems unless the name says otherwise. */
export const PAGE = {
  /** Size of one em of page type, metres. Tunable: pageEmMm. */
  get emMetres(): number {
    return TUNABLES.pageEmMm / 1000;
  },
  /** Legibility floor: metres of em per metre of viewing distance. */
  minEmPerMetre: 0.024,
  /** Width of the text column. */
  measureEm: 20,
  marginInnerEm: 1.6,
  marginOuterEm: 2,
  marginTopEm: 2,
  marginBottomEm: 1.8,
  /** Baseline to baseline. */
  leadingEm: 1.32,
  /** Text lines the page has room for, not counting the heading and the foot line. */
  textLines: 13,
  /** Space under the heading and above the foot line, in lines. */
  headGapLines: 0.7,
  footGapLines: 0.7,
  /** First-line indent of every paragraph after the first. */
  indentEm: 1.2,
  /** Canvas pixels per em. 76 puts about 2,000 pixels down the page. */
  pixelsPerEm: 76,
};

/** The page turn. */
export const TURN = {
  seconds: 1.5,
  /** Share of the turn the free edge needs; the spine side starts that much later. Below 1, so the page curls. */
  edgeLead: 0.75,
  /** How sharply the curl concentrates towards the free edge. */
  curlPower: 1.5,
};

/** Desktop (no headset) viewing. */
export const DESKTOP = {
  /** Vertical field of view, degrees. */
  fov: 60,
  /** Opening pitch, degrees. Negative looks down; this frames the book on its stand. */
  startPitchDeg: -22,
  /** Pitch once the plate has opened: a little down, so the book waiting at lap height shows at the foot of the view. */
  insidePitchDeg: -18,
  /** How far the mouse can pitch the view up or down, degrees. */
  pitchLimitDeg: 60,
  /** Pointer travel, in CSS pixels, before a press becomes a look-drag. */
  dragSlopPx: 5,
};

/** Point-and-pinch. */
export const PINCH = {
  /** A mouse or touch press that travels further than this is a drag, not a pinch. CSS pixels. */
  screenSlopPx: 6,
};
