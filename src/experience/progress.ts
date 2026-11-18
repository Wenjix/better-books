/**
 * Where the reader had got to, kept on this device so that a visit cut short
 * (the headset came off for good, the page reloaded) can be picked up again.
 *
 * It is saved as the reader goes. Next time, the first page offers "Continue"
 * beside "Start again". Storage can be refused; nothing here ever throws
 * because of it, and then there is simply nothing to continue.
 */

const KEY = "borodino-plate-progress";
const PLATE_ID = /^[A-Za-z0-9_-]+$/;
const STATES = ["page", "plate", "inside"] as const;

export interface Progress {
  /** The state to land in. The opening spread is not progress and is never saved. */
  state: (typeof STATES)[number];
  /** The plate printed in the book. */
  book: string;
  /** The plate that was up or open. The same as `book` on the page. */
  plate: string;
  /** How far the narration had got, seconds. */
  narration: number;
  /** Every plate opened so far, the book's own first. */
  opened: string[];
  savedAt: string;
}

/**
 * The state a visit is picked up in, if it was left in `state`. The walk-in
 * is a moment inside a plate: a visit left there is picked up inside it.
 * Null where there is nothing to pick up: the opening spread, and the dark
 * between plates.
 */
export function savedState(state: string): Progress["state"] | null {
  if (state === "walkin") return "inside";
  return (STATES as readonly string[]).includes(state) ? (state as Progress["state"]) : null;
}

function valid(value: unknown): value is Progress {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<Progress>;
  const id = (v: unknown): boolean => typeof v === "string" && PLATE_ID.test(v);
  return (
    (STATES as readonly unknown[]).includes(p.state) &&
    id(p.book) &&
    id(p.plate) &&
    typeof p.narration === "number" &&
    Number.isFinite(p.narration) &&
    p.narration >= 0 &&
    Array.isArray(p.opened) &&
    p.opened.every(id) &&
    typeof p.savedAt === "string"
  );
}

export class ProgressStore {
  constructor(private readonly storage: Storage | null, private readonly key = KEY) {}

  /** What was saved, or null if there is nothing that can be continued. */
  load(): Progress | null {
    try {
      const raw = this.storage?.getItem(this.key);
      const saved: unknown = raw ? JSON.parse(raw) : null;
      return valid(saved) ? saved : null;
    } catch {
      return null;
    }
  }

  save(progress: Progress): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(progress));
    } catch {
      // Refused or full: this visit cannot be continued later.
    }
  }

  clear(): void {
    try {
      this.storage?.removeItem(this.key);
    } catch {
      // Nothing to do.
    }
  }
}
