/**
 * Plates that have been fetched and decoded, kept ready.
 *
 * Going from one plate to another must not wait on the network in the dark,
 * and coming back must not depend on it at all, so a plate is prepared ahead
 * of time and kept while it may be needed again. What is kept is the decoded
 * picture and depth, on the CPU side; nothing here is on the GPU.
 */
export class PlateCache<T> {
  private readonly loading = new Map<string, Promise<T>>();
  private readonly loaded = new Map<string, T>();

  constructor(
    private readonly load: (id: string) => Promise<T>,
    /** Called with a plate that is no longer kept. */
    private readonly release: (plate: T) => void = () => {},
  ) {}

  /** Fetch and decode a plate, once. Asking again returns the same plate. */
  prepare(id: string): Promise<T> {
    const known = this.loading.get(id);
    if (known) return known;
    const attempt: Promise<T> = this.load(id).then(
      (plate) => {
        // Dropped by keep() while it was on its way: let it go.
        if (this.loading.get(id) === attempt) this.loaded.set(id, plate);
        else this.release(plate);
        return plate;
      },
      (err) => {
        // Forget the failure, so the plate can be asked for again.
        if (this.loading.get(id) === attempt) this.loading.delete(id);
        throw err;
      },
    );
    this.loading.set(id, attempt);
    return attempt;
  }

  /** The plate, if it is ready now. Never waits. */
  ready(id: string): T | null {
    return this.loaded.get(id) ?? null;
  }

  /**
   * Forget every plate, letting none go: what is still in the scene keeps what it
   * holds, and frees it itself when it leaves. Plates already on their way are
   * released when they land.
   */
  forget(): void {
    this.loading.clear();
    this.loaded.clear();
  }

  /** Keep these plates and let every other one go. */
  keep(ids: readonly string[]): void {
    for (const id of [...this.loading.keys()]) {
      if (ids.includes(id)) continue;
      this.loading.delete(id);
      const plate = this.loaded.get(id);
      if (plate === undefined) continue;
      this.loaded.delete(id);
      this.release(plate);
    }
  }
}
