/**
 * Is anyone there?
 *
 * The viewer is present when the tab is visible and, if a headset session is
 * running, the session is fully visible. Taking the headset off, opening the
 * system menu, or switching tabs all end presence.
 *
 * This listens to the browser's events directly. It cannot poll from the frame
 * loop, because the frame loop is exactly what stops when the headset comes off.
 */

export interface VisibilitySource extends EventTarget {
  readonly hidden: boolean;
}

export interface SessionLike extends EventTarget {
  readonly visibilityState: string;
}

export class Presence {
  private session: SessionLike | null = null;
  private readonly listeners = new Set<(present: boolean) => void>();
  private last: boolean;

  constructor(private readonly doc: VisibilitySource) {
    doc.addEventListener("visibilitychange", this.check);
    this.last = this.compute();
  }

  get isPresent(): boolean {
    return this.compute();
  }

  /** Follow a headset session, or pass null when there is none. */
  attachSession(session: SessionLike | null): void {
    if (session === this.session) return;
    this.session?.removeEventListener("visibilitychange", this.check);
    this.session?.removeEventListener("end", this.handleEnd);
    this.session = session;
    session?.addEventListener("visibilitychange", this.check);
    session?.addEventListener("end", this.handleEnd);
    this.check();
  }

  /** Calls `listener` whenever presence changes. Returns a function that stops it. */
  onChange(listener: (present: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private compute(): boolean {
    if (this.doc.hidden) return false;
    return this.session === null || this.session.visibilityState === "visible";
  }

  private readonly check = (): void => {
    const now = this.compute();
    if (now === this.last) return;
    this.last = now;
    for (const listener of this.listeners) listener(now);
  };

  private readonly handleEnd = (): void => {
    this.attachSession(null);
  };
}
