/**
 * Every load has a deadline. A request that never answers must not leave the
 * reader waiting: when the time is up the load is treated as failed, and the
 * build steps down to whatever it can show without it.
 */
export function withTimeout<T>(load: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} took longer than ${ms / 1000} s`)), ms);
    load.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** How long each kind of file is given, milliseconds. */
export const DEADLINES = {
  /** book.json, a plate's meta.json, the timing file. Small; if these are slow, everything is. */
  json: 8000,
  /** A plate's picture: the largest file there is. */
  picture: 20000,
  /** Its depth map. Without it the plate opens flat. */
  depth: 12000,
  /** Its notes. Without them the plate opens without notes. */
  notes: 6000,
  /** The book face. Without it the pages are set in a system serif. */
  fonts: 6000,
  /** One recorded sound. Without it the synthesised sound it replaces is used. */
  sound: 15000,
  /** A plate's walk-in clip, enough of it to play through. Without it the walk-in is not offered. */
  walkin: 20000,
} as const;
