import type { StateId } from "../experience/experience.js";

/**
 * Debug switches read from the page URL.
 *
 *   ?plate=test     load content/plates/test instead of the book's own plate
 *   ?state=inside   start in a state (book, page, plate, inside), skipping the animations
 *   ?open=0.5       start inside with the relief this far open, 0 to 1
 *   ?debug          show the desktop panel of tunables and statistics
 */
export interface DebugOptions {
  plate?: string;
  state?: StateId;
  open?: number;
  panel: boolean;
}

const STATES: readonly StateId[] = ["book", "page", "plate", "inside"];

export function readDebugOptions(search: string): DebugOptions {
  const query = new URLSearchParams(search);
  const options: DebugOptions = { panel: query.has("debug") };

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
