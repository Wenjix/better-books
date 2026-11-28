import { COLOUR_COUNT, EMBLEM_COUNT, type Mark } from "./model.js";

/**
 * What this device remembers: a random id, the reader's bookplate, their own
 * marks, marks still waiting to be sent, and when each plate was last opened.
 * No names, no accounts.
 *
 * Storage can be refused (private windows, full disks, blocked site data).
 * Nothing here ever throws because of it: the visit simply is not remembered.
 */

const KEY = "borodino-plate";

export interface Bookplate {
  emblem: number;
  colour: number;
}

/** A mark that could not be sent. It is tried once more, at the next launch. */
export interface Pending {
  localId: string;
  plate: string;
  u: number;
  v: number;
  kind: number;
  tried: boolean;
}

interface Saved {
  device: string;
  bookplate: Bookplate;
  own: Record<string, Mark[]>;
  pending: Pending[];
  liked: string[];
  lastSeen: Record<string, string>;
}

function fresh(): Saved {
  return {
    device: crypto.randomUUID(),
    bookplate: { emblem: Math.floor(Math.random() * EMBLEM_COUNT), colour: Math.floor(Math.random() * COLOUR_COUNT) },
    own: {},
    pending: [],
    liked: [],
    lastSeen: {},
  };
}

export class LocalStore {
  private loaded?: Saved;

  constructor(private readonly storage: Storage | null) {}

  private get data(): Saved {
    if (!this.loaded) {
      this.loaded = this.load();
      this.save();
    }
    return this.loaded;
  }

  get device(): string {
    return this.data.device;
  }

  get bookplate(): Bookplate {
    return { ...this.data.bookplate };
  }

  setBookplate(bookplate: Bookplate): void {
    this.data.bookplate = { ...bookplate };
    this.save();
  }

  ownMarks(plate: string): Mark[] {
    return [...(this.data.own[plate] ?? [])];
  }

  /** How many marks the reader has left, in every plate. */
  get ownCount(): number {
    return Object.values(this.data.own).reduce((sum, marks) => sum + marks.length, 0);
  }

  addOwn(mark: Mark): void {
    const list = this.data.own[mark.plate] ??= [];
    // A repeat post can come back with the mark already stored: keep one.
    const at = list.findIndex((m) => m.id === mark.id);
    if (at >= 0) list[at] = mark;
    else list.push(mark);
    this.save();
  }

  /** Swap a mark held on the device for the one the server stored. */
  replaceOwn(localId: string, mark: Mark): void {
    const list = this.data.own[mark.plate] ?? [];
    // Either id may be the one to replace: a list can have reconciled the
    // server id while a retry was still in flight, and its replace must not
    // then store the same mark twice.
    const at = list.findIndex((m) => m.id === localId || m.id === mark.id);
    if (at >= 0) list[at] = mark;
    else list.push(mark);
    this.data.own[mark.plate] = list;
    this.save();
  }

  get pending(): Pending[] {
    return this.data.pending.map((p) => ({ ...p }));
  }

  addPending(pending: Pending): void {
    this.data.pending.push(pending);
    this.save();
  }

  /** Record that a held mark has had its second try. */
  markTried(localId: string): void {
    for (const p of this.data.pending) if (p.localId === localId) p.tried = true;
    this.save();
  }

  removePending(localId: string): void {
    this.data.pending = this.data.pending.filter((p) => p.localId !== localId);
    this.save();
  }

  hasLiked(id: string): boolean {
    return this.data.liked.includes(id);
  }

  addLiked(id: string): void {
    if (!this.hasLiked(id)) this.data.liked.push(id);
    this.save();
  }

  /** When this plate was last opened here, as an ISO date, or null if never. */
  lastSeen(plate: string): string | null {
    return this.data.lastSeen[plate] ?? null;
  }

  setLastSeen(plate: string, iso: string): void {
    this.data.lastSeen[plate] = iso;
    this.save();
  }

  private load(): Saved {
    try {
      const raw = this.storage?.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Saved>;
        if (typeof saved.device === "string" && saved.bookplate) {
          return { ...fresh(), ...saved } as Saved;
        }
      }
    } catch {
      // Unreadable or refused: start again.
    }
    return fresh();
  }

  private save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Refused or full: this visit is not remembered.
    }
  }
}

/** The browser's storage, or null where even asking for it throws. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
