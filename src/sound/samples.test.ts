import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_FOR, Samples, cannonIds, loadOrder, nextOf, readSounds } from "./samples.js";

describe("readSounds", () => {
  const manifest = {
    sounds: [
      { id: "pinch", group: "interface", file: "audio/pinch.mp3", seconds: 0.48 },
      { id: "ambient_field", group: "ambient", file: "audio/ambient_field.wav", loop: true, seconds: 30 },
      { id: "cannon_2", group: "cannon", file: "audio/cannon_2.mp3" },
    ],
  };

  it("lists each sound the manifest names, with where its file is and whether it loops", () => {
    expect(readSounds(manifest)).toEqual([
      { id: "pinch", group: "interface", file: "audio/pinch.mp3", loop: false, seconds: 0.48 },
      { id: "ambient_field", group: "ambient", file: "audio/ambient_field.wav", loop: true, seconds: 30 },
      { id: "cannon_2", group: "cannon", file: "audio/cannon_2.mp3", loop: false, seconds: Number.POSITIVE_INFINITY },
    ]);
  });

  it("gives nothing for a manifest with no sounds, or for something that is not a manifest", () => {
    expect(readSounds({ narration: {} })).toEqual([]);
    expect(readSounds(null)).toEqual([]);
    expect(readSounds("oops")).toEqual([]);
  });

  it("leaves out an entry that is not whole, or whose file could reach outside the content folder", () => {
    const sounds = readSounds({
      sounds: [
        { id: "pinch" },
        { id: "note_open", group: "interface", file: "../secrets.mp3" },
        { id: "mark_place", group: "interface", file: "https://example.com/a.mp3" },
        { id: "page_turn", group: "page", file: "audio/page_turn.mp3" },
        42,
      ],
    });
    expect(sounds.map((s) => s.id)).toEqual(["page_turn"]);
  });
});

describe("the sounds the interface makes", () => {
  it("has a file for every one of them", () => {
    expect(SAMPLE_FOR).toEqual({
      pageTurn: "page_turn",
      lift: "plate_lift",
      open: "plate_open",
      close: "plate_close",
      pinch: "pinch",
      note: "note_open",
      mark: "mark_place",
    });
  });

  it("knows which of the loaded sounds are guns", () => {
    expect(cannonIds(["pinch", "cannon_3", "ambient_field", "cannon_1"])).toEqual(["cannon_1", "cannon_3"]);
  });
});

describe("nextOf", () => {
  it("picks one of the guns", () => {
    for (const r of [0, 0.3, 0.6, 0.999]) expect(nextOf(4, -1, () => r)).toBeGreaterThanOrEqual(0);
    expect(nextOf(4, -1, () => 0.999)).toBe(3);
  });

  it("never picks the same gun twice running when there is another", () => {
    for (let last = 0; last < 4; last++) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.999]) expect(nextOf(4, last, () => r)).not.toBe(last);
    }
  });

  it("has no choice with one gun, and none with none", () => {
    expect(nextOf(1, 0, () => 0.5)).toBe(0);
    expect(nextOf(0, -1, () => 0.5)).toBe(-1);
  });
});

describe("loadOrder", () => {
  const sound = (id: string, seconds: number, loop = false) => ({ id, group: "g", file: `audio/${id}.mp3`, loop, seconds });

  it("fetches the shortest sounds first: a pinch needs its click long before a gun is due", () => {
    const order = loadOrder([sound("ambient_field", 30, true), sound("cannon_1", 5), sound("cannon_2", 5), sound("page_turn", 1.46), sound("plate_open", 3.98), sound("pinch", 0.48)]);
    expect(order.map((s) => s.id)).toEqual(["pinch", "page_turn", "plate_open", "cannon_1", "cannon_2", "ambient_field"]);
  });

  it("leaves the looping bed to the last, whatever its length", () => {
    expect(loadOrder([sound("bed", 2, true), sound("cannon_1", 5)]).map((s) => s.id)).toEqual(["cannon_1", "bed"]);
  });
});

describe("Samples.load", () => {
  afterEach(() => vi.unstubAllGlobals());

  const context = () => ({ decodeAudioData: async (bytes: ArrayBuffer) => ({ duration: bytes.byteLength }), createBuffer: () => ({ getChannelData: () => new Float32Array(0) }) }) as unknown as AudioContext;
  const manifest = {
    sounds: [
      { id: "pinch", group: "interface", file: "audio/pinch.mp3", seconds: 0.5 },
      { id: "note_open", group: "interface", file: "audio/note_open.mp3", seconds: 1 },
      { id: "mark_place", group: "interface", file: "audio/mark_place.mp3", seconds: 1.1 },
    ],
  };
  const never = new Promise<ArrayBuffer>(() => {});

  it("gives up on a sound whose download stalls after its headers, and still loads the ones behind it", async () => {
    // The first two answer at once with headers and then never send a body: both loaders would wait for ever.
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("audio.json")) return { ok: true, json: async () => manifest };
      const stalls = url.includes("pinch") || url.includes("note_open");
      return { ok: true, arrayBuffer: () => (stalls ? never : Promise.resolve(new ArrayBuffer(8))) };
    });
    const ready: string[] = [];
    const samples = new Samples(context(), (id) => ready.push(id), 30);
    await samples.load();
    expect(ready).toEqual(["mark_place"]);
    expect(samples.get("mark_place")).toBeDefined();
    expect(samples.get("pinch")).toBeUndefined();
  });

  it("loads every sound when all of them arrive", async () => {
    vi.stubGlobal("fetch", async (url: string) => (url.endsWith("audio.json") ? { ok: true, json: async () => manifest } : { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    const samples = new Samples(context(), () => {}, 200);
    await samples.load();
    expect(["pinch", "note_open", "mark_place"].every((id) => samples.get(id) !== undefined)).toBe(true);
    expect(samples.groupOf("pinch")).toBe("interface");
  });

  it("keeps quiet and loads nothing when the list of sounds cannot be had", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 404, statusText: "Not Found" }));
    const samples = new Samples(context(), () => {}, 50);
    await expect(samples.load()).resolves.toBeUndefined();
    expect(samples.get("pinch")).toBeUndefined();
  });
});
