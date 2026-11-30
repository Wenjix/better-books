import { describe, expect, it } from "vitest";
import { BALLROOM, ROOM_KEY, RoomLibrary } from "./library.js";

function shelf(initial?: string) {
  const data = new Map<string, string>();
  if (initial) data.set(ROOM_KEY, initial);
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, v: string) => { data.set(key, v); } };
}

describe("the reader's room collection", () => {
  it("accepts only the specific passage and grants the room once", () => {
    const room = new RoomLibrary(shelf("corrupted"));
    room.useBallroom(true);
    expect(room.earn("a-preview")).toBe(false);
    expect(room.state).toBe("locked");
    expect(room.earn(BALLROOM)).toBe(true);
    expect(room.earn(BALLROOM)).toBe(false);
    expect(room.state).toBe("in-use");
  });

  it("carries across books and visits, including a choice of lamplight in another tab", () => {
    const storage = shelf();
    const first = new RoomLibrary(storage), second = new RoomLibrary(storage);
    first.earn(BALLROOM);
    second.useBallroom(false);
    expect(first.earn(BALLROOM)).toBe(false);
    expect(first.state).toBe("kept");
    const next = new RoomLibrary(storage);
    expect(next.earn(undefined)).toBe(false);
    expect(next.state).toBe("kept");
    next.useBallroom(true);
    expect(new RoomLibrary(storage).state).toBe("in-use");
  });

  it("keeps the reward usable for the session if storage refuses the write", () => {
    const room = new RoomLibrary({ ...shelf(), setItem: () => { throw new Error("quota"); } });
    expect(room.earn(BALLROOM)).toBe(true);
    expect(room.durable).toBe(false);
    room.useBallroom(false);
    expect(room.state).toBe("kept");
    expect(room.earn(BALLROOM)).toBe(false);
  });

  it("opens and reads with storage disabled", () => {
    const room = new RoomLibrary(null);
    expect(room.earn(BALLROOM)).toBe(true);
    expect(room.state).toBe("in-use");
    expect(room.durable).toBe(false);
  });
});
