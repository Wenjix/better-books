import type { StateId } from "../experience/experience.js";

/**
 * Debug switches read from the page URL.
 *
 *   ?plate=test     load content/plates/test instead of the book's own plate
 *   ?state=inside   start in a state (book, page, plate, inside, walkin), skipping the animations
 *   ?loop=1         with ?state=walkin: keep the clip going round, to judge it
 *   ?walkin=1       offer the walk-in for this visit, whatever FEATURE_WALKIN says (see features.ts)
 *   ?open=0.5       start inside with the relief this far open, 0 to 1
 *   ?debug=1        show the panel: sliders and statistics on a desktop, statistics and the last errors in the headset
 *   ?stats=1        show the frame rate alone
 *   ?mode=desktop   the Enter button starts the mouse mode even where a headset is on offer (the simulator)
 *   ?fail=depth     make a load fail, to see the build step down: image, depth, audio, sounds, marks, walkin; commas for several
 *
 * Any tunable can also be set from the URL by its name: see tunables.ts.
 */
export const FAULTS = ["image", "depth", "audio", "sounds", "marks", "walkin"] as const;
export type Fault = (typeof FAULTS)[number];

export interface DebugOptions {
  plate?: string;
  state?: StateId;
  open?: number;
  /** Keep the walk-in's clip going round. */
  loop: boolean;
  /** Offer the walk-in for this visit. */
  walkin: boolean;
  panel: boolean;
  stats: boolean;
  desktop: boolean;
  fail: Set<Fault>;
}

/** A switch is on when it is present, unless it says 0 or false. */
function isOn(query: URLSearchParams, name: string): boolean {
  const value = query.get(name);
  return value !== null && value !== "0" && value !== "false";
}

const STATES: readonly StateId[] = ["book", "page", "plate", "inside", "walkin"];

export function readDebugOptions(search: string): DebugOptions {
  const query = new URLSearchParams(search);
  const options: DebugOptions = {
    loop: isOn(query, "loop"),
    walkin: isOn(query, "walkin"),
    panel: isOn(query, "debug"),
    stats: isOn(query, "stats"),
    desktop: query.get("mode") === "desktop",
    fail: new Set((query.get("fail") ?? "").split(",").filter((name): name is Fault => (FAULTS as readonly string[]).includes(name))),
  };

  // The id becomes part of a file path, so only plain names are accepted.
  const plate = query.get("plate");
  if (plate && /^[A-Za-z0-9_-]+$/.test(plate)) options.plate = plate;

  const state = query.get("state") as StateId | null;
  if (state && STATES.includes(state)) options.state = state;

  const open = query.get("open");
  if (open !== null && open !== "" && Number.isFinite(Number(open))) {
    options.open = Math.min(1, Math.max(0, Number(open)));
    options.state ??= "inside";
  }
  return options;
}
