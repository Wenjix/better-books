import { MARKS_PER_DEVICE, type Mark, returnCount } from "./model.js";
import type { LocalStore } from "./storage.js";

/**
 * The browser's side of the marks service.
 *
 * The experience never waits on the network. Every request is given two
 * seconds; if it fails or runs out of time, the answer comes from a snapshot
 * baked into the build, plus the reader's own marks kept on this device.
 */

export type Source = "service" | "snapshot" | "none";

export interface Count {
  /** Marks in the plate, and distinct readers who left them. */
  marks: number;
  readers: number;
  /** Marks that arrived since this reader's last visit, not counting their own. */
  fresh: number;
  source: Source;
}

interface Snapshot {
  plates: Record<string, { count: { marks: number; readers: number }; marks: Mark[] }>;
}

/** The service answered, and the answer was no. `status` is the HTTP status. */
export class Refusal extends Error {
  constructor(readonly status: number) {
    super(`The marks service answered ${status}.`);
  }
}

/** A mark kept on this device only: its post has not reached the service. */
const isLocal = (mark: Mark): boolean => mark.id.startsWith("local.");

/** A refusal that will not change by asking again: the request itself is not acceptable. */
const isFinal = (err: unknown): boolean => err instanceof Refusal && err.status >= 400 && err.status < 500 && err.status !== 429;

export class MarksClient {
  private readonly timeoutMs: number;
  private readonly base: string;
  private snapshotLoad: Promise<Snapshot | null> | null = null;

  constructor(
    private readonly store: LocalStore,
    private readonly fetcher: typeof fetch = (input, init) => fetch(input, init),
    options: { timeoutMs?: number; base?: string } = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? 2000;
    this.base = options.base ?? ".";
  }

  /** How many marks and readers a plate has. This is all that is asked before the plate is opened. */
  async count(plate: string): Promise<Count> {
    const since = this.store.lastSeen(plate);
    const query = since ? `?since=${encodeURIComponent(since)}` : "";
    try {
      const r = (await this.ask(`${this.base}/api/plates/${plate}/count${query}`)) as { marks: number; readers: number; newSince: number };
      // Only the reader's marks that the service has: one still held on this device is not in its count.
      const ownSince = this.store.ownMarks(plate).filter((m) => !isLocal(m) && (!since || m.createdAt > since)).length;
      return { ...this.atLeastOwn(plate, r.marks, r.readers), fresh: since ? returnCount(r.newSince, ownSince) : 0, source: "service" };
    } catch {
      const saved = (await this.snapshot())?.plates[plate];
      // With neither to go by, the source says so; the numbers are this device's own and nothing more.
      return saved
        ? { ...this.atLeastOwn(plate, saved.count.marks, saved.count.readers), fresh: 0, source: "snapshot" }
        : { ...this.atLeastOwn(plate, 0, 0), fresh: 0, source: "none" };
    }
  }

  /**
   * A count that is never less than what this device itself holds.
   *
   * A mark this reader left may or may not be in the number the service (or
   * the snapshot) gives: a post can be stored and its answer lost, and the
   * count does not say whose marks it counted. So the held marks are not
   * added to it, which could count one twice. They only set a floor: a plate
   * holds at least this device's marks, and at least one reader if it has
   * any. That is enough to stop the page saying nobody has marked a plate
   * this very reader has, and it can never say more than is true.
   */
  private atLeastOwn(plate: string, marks: number, readers: number): { marks: number; readers: number } {
    const own = this.store.ownMarks(plate).length;
    return { marks: Math.max(marks, own), readers: Math.max(readers, own > 0 ? 1 : 0) };
  }

  /** The marks in a plate. Ask only once the plate has been opened. */
  async list(plate: string): Promise<{ marks: Mark[]; source: Source }> {
    // The reader's own marks are read once the answer is in, so one left while waiting is not lost.
    // Where both have a mark, the service's copy wins: it carries the likes.
    const merged = (others: Mark[]): Mark[] => {
      // A timed-out post keeps a local.* copy on this device while the service
      // may already have stored the same mark under its own id. Only a mark the
      // service itself calls this device's may stand for the local one: display
      // fields alone cannot prove ownership — another reader can leave the same
      // glyph at the same spot, and the service omits who left any mark.
      const twin = (a: Mark, b: Mark) =>
        a.u === b.u && a.v === b.v && a.kind === b.kind && a.emblem === b.emblem && a.colour === b.colour;
      const own = this.store.ownMarks(plate).filter((m) => {
        if (!isLocal(m)) return true;
        const committed = others.find((o) => o.own === true && twin(o, m));
        if (!committed) return true;
        // It reached the service after all: learn its real id and stop waiting to retry.
        this.store.replaceOwn(m.id, committed);
        this.store.removePending(m.id);
        return false;
      });
      return [...new Map([...own, ...others].map((m) => [m.id, m])).values()];
    };
    try {
      const r = (await this.ask(`${this.base}/api/plates/${plate}/marks?device=${encodeURIComponent(this.store.device)}`)) as { marks: Mark[] };
      return { marks: merged(r.marks), source: "service" };
    } catch {
      const saved = (await this.snapshot())?.plates[plate];
      return saved ? { marks: merged(saved.marks), source: "snapshot" } : { marks: this.store.ownMarks(plate), source: "none" };
    }
  }

  /** Whether this reader may still leave a mark in a plate. */
  canMark(plate: string): boolean {
    return this.store.ownMarks(plate).length < MARKS_PER_DEVICE;
  }

  /**
   * Leave a mark. It is kept on this device whatever the network does; if
   * the post fails it is held and tried once more at the next launch. Only a
   * mark the service refuses outright is dropped: the promise then rejects.
   */
  async post(plate: string, at: { u: number; v: number; kind: number }): Promise<Mark> {
    if (!this.canMark(plate)) throw new Error("You have left your three marks in this plate.");
    try {
      const mark = await this.send(plate, at);
      this.store.addOwn(mark);
      return mark;
    } catch (err) {
      if (isFinal(err)) throw err;
      const { emblem, colour } = this.store.bookplate;
      const local: Mark = { id: `local.${crypto.randomUUID()}`, plate, ...at, emblem, colour, createdAt: new Date().toISOString(), likes: 0 };
      this.store.addOwn(local);
      this.store.addPending({ localId: local.id, plate, ...at, tried: false });
      return local;
    }
  }

  /** At launch: give each held mark its one more try. */
  async retryPending(): Promise<void> {
    for (const held of this.store.pending) {
      if (held.tried) continue;
      this.store.markTried(held.localId);
      try {
        const mark = await this.send(held.plate, held);
        this.store.replaceOwn(held.localId, mark);
        this.store.removePending(held.localId);
      } catch {
        // It stays on this device, shown to its owner, and is not tried again.
      }
    }
  }

  /** Like a mark, once per device. Returns the new count, or null if it could not be sent. */
  async like(id: string): Promise<number | null> {
    if (this.store.hasLiked(id)) return null;
    try {
      const r = (await this.ask(`${this.base}/api/marks/${id}/like`, { device: this.store.device })) as { likes: number };
      this.store.addLiked(id);
      return r.likes;
    } catch {
      return null;
    }
  }

  private async send(plate: string, at: { u: number; v: number; kind: number }): Promise<Mark> {
    const { emblem, colour } = this.store.bookplate;
    const body = { u: at.u, v: at.v, kind: at.kind, emblem, colour, device: this.store.device };
    const r = (await this.ask(`${this.base}/api/plates/${plate}/marks`, body)) as { mark: Mark };
    return r.mark;
  }

  /** One request, with a deadline. Throws on a timeout or any answer that is not a success. */
  private async ask(url: string, body?: unknown): Promise<unknown> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher(url, {
        signal: abort.signal,
        ...(body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      });
      if (!response.ok) throw new Refusal(response.status);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  private snapshot(): Promise<Snapshot | null> {
    this.snapshotLoad ??= this.ask(`${this.base}/marks-snapshot.json`).then(
      (s) => (s && typeof s === "object" && "plates" in s ? (s as Snapshot) : null),
      () => null,
    );
    return this.snapshotLoad;
  }
}
