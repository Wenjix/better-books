/** The shelf belongs to the reader. Finishing a session or starting another
 * book resets the bookmark independently of this room and its preference. */
export const BALLROOM = "english-quay";
export const ROOM_KEY = "better-books-room:" + BALLROOM;
type RoomState = "locked" | "in-use" | "kept";
type ShelfStorage = Pick<Storage, "getItem" | "setItem">;

export class RoomLibrary {
  state: RoomState = "locked";
  durable: boolean;

  constructor(private readonly storage: ShelfStorage | null) {
    this.durable = !!storage;
    this.sync();
  }

  private sync(): void {
    if (!this.durable) return;
    try {
      const stored = this.storage?.getItem(ROOM_KEY);
      this.state = stored === "in-use" || stored === "kept" ? stored : "locked";
    } catch {
      this.durable = false;
    }
  }

  private save(state: RoomState): void {
    this.state = state;
    if (!this.durable) return;
    try {
      this.storage?.setItem(ROOM_KEY, state);
    } catch {
      this.durable = false;
    }
  }

  /** A later read must respect a reader who already chose lamplight. */
  earn(room: string | undefined): boolean {
    this.sync();
    if (room !== BALLROOM || this.state !== "locked") return false;
    this.save("in-use");
    return true;
  }

  useBallroom(use: boolean): void {
    this.sync();
    if (this.state !== "locked") this.save(use ? "in-use" : "kept");
  }
}
