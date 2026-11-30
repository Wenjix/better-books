/**
 * Where the reader had got to, kept on this device so that a visit cut short
 * (the headset came off for good, the page reloaded) can be picked up again.
 *
 * It is saved as the reader goes. Next time, the first page offers "Continue"
 * beside "Start again". Storage can be refused; nothing here ever throws
 * because of it, and then there is simply nothing to continue.
 */

const KEY = "better-books-reading-progress";
const PREVIOUS_KEYS = ["borodino-social-demo-progress", "borodino-plate-progress"];
/**
 * Where the earlier build's demo kept its place. Saves are mirrored there, so a rollback picks up this
 * visit and not an older one. The earlier public reader's place is only ever read, never written.
 */
const ROLLBACK_KEY = "borodino-social-demo-progress";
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

function readBookmark(raw: string | null | undefined, book?: string): Progress | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return valid(value) && (!book || value.book === book) ? value : null;
  } catch {
    return null;
  }
}

export class ProgressStore {
  constructor(private readonly storage: Storage | null) {}

  /** What was saved, or null if there is nothing that can be continued. */
  load(book?: string): Progress | null {
    try {
      const current = this.storage?.getItem(KEY);
      if (current === "null") return null;
      const bookmark = readBookmark(current);
      if (bookmark) return !book || bookmark.book === book ? bookmark : null;

      // Both former entry points could save a visit. Keep the most recent place in this book.
      let latest: Progress | null = null;
      for (const key of PREVIOUS_KEYS) {
        const saved = readBookmark(this.storage?.getItem(key), book);
        if (saved && (!latest || (Date.parse(saved.savedAt) || 0) > (Date.parse(latest.savedAt) || 0))) {
          latest = saved;
        }
      }
      if (!latest) return null;
      // The former ribbon could leave the reader in a secondary plate. Resume at the book's own painting.
      const place = { ...latest, plate: latest.book, opened: latest.opened.filter(id => id === latest.book) };
      // Adopted, not moved: the former entry stays as it was until this visit saves a place of its own.
      try {
        this.storage?.setItem(KEY, JSON.stringify(place));
      } catch {
        // Full or refused: the place is still good for this visit.
      }
      return place;
    } catch {
      return null;
    }
  }

  save(progress: Progress): void {
    try {
      const saved = JSON.stringify(progress);
      this.storage?.setItem(KEY, saved);
      this.storage?.setItem(ROLLBACK_KEY, saved);
    } catch {
      // Refused or full: this visit cannot be continued later.
    }
  }

  clear(): void {
    try {
      // An explicit empty bookmark keeps Start again from restoring an older visit.
      this.storage?.setItem(KEY, "null");
      // The earlier build has no empty bookmark: for it, nothing saved is nothing to continue.
      this.storage?.removeItem(ROLLBACK_KEY);
    } catch {
      // Nothing to do.
    }
  }
}
