// Every tunable number lives here, so a headset session can be tuned from one file.

/** The seated viewer. The world is laid out around this eye point, facing -Z. */
export const SEAT = {
  /** World height of the seated eye point, in metres. The value is arbitrary; everything is placed relative to it. */
  eyeHeight: 1.2,
};

/** Where the book rests, relative to the eye. M0 puts the test target here. */
export const BOOK = {
  /** Metres in front of the eye. */
  distance: 0.52,
  /** Metres below the eye line. */
  drop: 0.26,
};

/** Desktop (no headset) viewing. */
export const DESKTOP = {
  /** Vertical field of view, degrees. */
  fov: 50,
  /** Opening pitch, degrees. Negative looks down, so the book starts in frame. */
  startPitchDeg: -18,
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
