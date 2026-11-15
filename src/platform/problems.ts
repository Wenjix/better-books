/**
 * What has gone wrong, kept where the reader's guide can see it.
 *
 * Two kinds of thing land here. A step down is expected: a load failed or ran
 * out of time and the build carried on with less (a plate opened flat, the
 * page read on in silence). It is written to the console as information, not
 * as an error. An uncaught error or a lost promise is not expected; it is
 * counted, so a run can be shown to have had none.
 *
 * The latest few lines of both are kept for the in-headset panel (?debug=1),
 * which on a borrowed headset is the only console there is.
 */

const LINE_LIMIT = 160;

export class ProblemLog {
  /** Errors and rejections that nothing caught. A clean run leaves this at 0. */
  uncaught = 0;

  private readonly lines: string[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly limit = 8,
    private readonly write: (line: string) => void = (line) => console.info(line),
  ) {}

  /** Record a step down, with the reason if there is one. */
  note(text: string, err?: unknown): void {
    const reason = err instanceof Error ? err.message : typeof err === "string" ? err : "";
    this.keep(reason ? `${text} (${reason})` : text);
    this.write(`[step down] ${text}${reason ? ` (${reason})` : ""}`);
  }

  /** The latest few lines, newest last. */
  recent(): string[] {
    return [...this.lines];
  }

  /** Count and keep whatever the page fails to catch. They still reach the console as errors. */
  watch(target: EventTarget): void {
    target.addEventListener("error", (event) => {
      this.uncaught += 1;
      this.keep(`Uncaught: ${(event as ErrorEvent).message ?? "error"}`);
    });
    target.addEventListener("unhandledrejection", (event) => {
      this.uncaught += 1;
      const reason = (event as PromiseRejectionEvent).reason;
      this.keep(`Unhandled rejection: ${reason instanceof Error ? reason.message : String(reason)}`);
    });
  }

  /** Calls `listener` after anything new is kept. Returns a function that stops it. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private keep(line: string): void {
    this.lines.push(line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT - 1)}…` : line);
    if (this.lines.length > this.limit) this.lines.shift();
    for (const listener of this.listeners) listener();
  }
}

/** The one log the whole build writes to. */
export const problems = new ProblemLog();
