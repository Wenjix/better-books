import { describe, expect, it } from "vitest";
import { type ContentSource, checkContent, imageSize } from "./check.js";

const text = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

/** The first bytes of a JPEG: enough to carry its size. */
function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, // start of image, then a small APP0 segment to skip
    0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3,
  ]);
}

/** The first bytes of a PNG: signature and header chunk. */
function png(width: number, height: number, bitDepth = 16, colourType = 0, interlace = 0): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes.set([bitDepth, colourType, 0, 0, interlace], 24);
  return bytes;
}

const NOTES = [
  { id: "tree", u: 0.2, v: 0.4, text: "A tree stands nearest the viewer.", source: "Written for the test plate." },
  { id: "tent", u: 0.43, v: 0.64, text: "A tent in the middle distance.", source: "Written for the test plate." },
];

/** A small, valid set of content. Tests change one thing each. */
function content(change: (files: Record<string, Uint8Array>) => void = () => {}): ContentSource {
  const files: Record<string, Uint8Array> = {
    "book.json": text({
      title: "T", author: "A", edition: ["e"], part: "p", chapter: "c", translator: "t", turnHint: "h",
      page: { heading: "h", paragraphs: ["one two three four", "five six"], audio: "page.wav", timing: "page.timing.json" },
      plate: "a",
    }),
    "plates.json": text({ plates: ["a"] }),
    "page.wav": new Uint8Array([1]),
    "page.timing.json": text({ duration: 5, anchors: [[0.5, 0], [3, 4]] }),
    "plates/a/meta.json": text({
      id: "a", title: "P", artist: "X", year: 1843, image: "plate.jpg", widthCm: 355, heightCm: 200, scene: "relief",
      credit: "Scan from a public collection, public domain.",
      depth: { file: "depth.png", bits: 16, whiteIsFar: true }, notes: "notes.json",
    }),
    "plates/a/plate.jpg": jpeg(1920, 1082),
    "plates/a/depth.png": png(960, 541),
    "plates/a/notes.json": text(NOTES),
  };
  change(files);
  return {
    read: (path) => files[path] ?? null,
    plates: () => [...new Set(Object.keys(files).filter((f) => f.startsWith("plates/")).map((f) => f.split("/")[1]))],
  };
}

const problems = (change: (files: Record<string, Uint8Array>) => void): string => checkContent(content(change)).join("\n");

describe("imageSize", () => {
  it("reads the size of a JPEG and of a PNG", () => {
    expect(imageSize(jpeg(1920, 1082))).toMatchObject({ width: 1920, height: 1082 });
    expect(imageSize(png(960, 541))).toMatchObject({ width: 960, height: 541, bitDepth: 16, colourType: 0 });
  });
  it("gives nothing for bytes that are neither", () => {
    expect(imageSize(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});

describe("checkContent", () => {
  it("passes a complete, valid set", () => {
    expect(checkContent(content())).toEqual([]);
  });

  it("fails a note with no source", () => {
    const out = problems((f) => (f["plates/a/notes.json"] = text([{ ...NOTES[0], source: "" }])));
    expect(out).toMatch(/plates\/a\/notes\.json.*"tree".*source/);
  });

  it("fails a note of more than 25 words", () => {
    const long = Array.from({ length: 26 }, (_, i) => `w${i}`).join(" ");
    const out = problems((f) => (f["plates/a/notes.json"] = text([{ ...NOTES[0], text: long }])));
    expect(out).toMatch(/"tree".*26 words.*25/);
  });

  it("passes a note of exactly 25 words", () => {
    const exact = Array.from({ length: 25 }, (_, i) => `w${i}`).join(" ");
    expect(problems((f) => (f["plates/a/notes.json"] = text([{ ...NOTES[0], text: exact }])))).toBe("");
  });

  it("fails more than four notes on a plate", () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ ...NOTES[0], id: `n${i}` }));
    expect(problems((f) => (f["plates/a/notes.json"] = text(five)))).toMatch(/5 notes.*4/);
  });

  it("fails a note placed outside the picture, and two notes with one id", () => {
    expect(problems((f) => (f["plates/a/notes.json"] = text([{ ...NOTES[0], u: 1.2 }])))).toMatch(/"tree".*u.*0 to 1/);
    expect(problems((f) => (f["plates/a/notes.json"] = text([NOTES[0], NOTES[0]])))).toMatch(/"tree".*more than once/);
  });

  it("fails every referenced file that is missing", () => {
    expect(problems((f) => delete f["page.wav"])).toMatch(/book\.json.*page\.wav.*missing/);
    expect(problems((f) => delete f["page.timing.json"])).toMatch(/page\.timing\.json.*missing/);
    expect(problems((f) => delete f["plates/a/plate.jpg"])).toMatch(/plates\/a\/meta\.json.*plate\.jpg.*missing/);
    expect(problems((f) => delete f["plates/a/depth.png"])).toMatch(/depth\.png.*missing/);
    expect(problems((f) => delete f["plates/a/notes.json"])).toMatch(/notes\.json.*missing/);
    expect(problems((f) => delete f["plates/a/meta.json"])).toMatch(/plates\/a\/meta\.json.*missing/);
  });

  it("fails a file that parses to null or to a scalar", () => {
    expect(problems((f) => (f["book.json"] = text(null)))).toMatch(/book\.json.*JSON object/);
    expect(problems((f) => (f["book.json"] = text(false)))).toMatch(/book\.json.*JSON object/);
    expect(problems((f) => (f["plates/a/meta.json"] = text(null)))).toMatch(/meta\.json.*JSON object/);
    expect(problems((f) => (f["plates/a/notes.json"] = text(null)))).toMatch(/notes\.json.*list of notes/);
  });

  it("fails when a field the loader requires is missing", () => {
    const book = problems((f) => {
      const content = JSON.parse(new TextDecoder().decode(f["book.json"]));
      delete content.author;
      delete content.page.heading;
      f["book.json"] = text(content);
    });
    expect(book).toMatch(/"author"/);
    expect(book).toMatch(/page\.heading/);
    expect(problems((f) => {
      const meta = JSON.parse(new TextDecoder().decode(f["plates/a/meta.json"]));
      delete meta.year;
      f["plates/a/meta.json"] = text(meta);
    })).toMatch(/meta\.json.*"year"/);
    expect(problems((f) => {
      const meta = JSON.parse(new TextDecoder().decode(f["plates/a/meta.json"]));
      meta.scene = "diorama";
      f["plates/a/meta.json"] = text(meta);
    })).toMatch(/meta\.json.*"scene"/);
  });

  it("fails an interlaced depth map", () => {
    expect(problems((f) => (f["plates/a/depth.png"] = png(960, 541, 16, 0, 1)))).toMatch(/depth\.png.*interlaced/);
  });

  it.each(["depth", "disparity"])("accepts %s depth encoding", (encoding) => {
    expect(problems((f) => {
      const meta = JSON.parse(new TextDecoder().decode(f["plates/a/meta.json"]));
      meta.depth.encoding = encoding;
      f["plates/a/meta.json"] = text(meta);
    })).toBe("");
  });

  it("rejects unknown depth encodings", () => {
    expect(problems((f) => {
      const meta = JSON.parse(new TextDecoder().decode(f["plates/a/meta.json"]));
      meta.depth.encoding = "inverse";
      f["plates/a/meta.json"] = text(meta);
    })).toMatch(/depth\.encoding/);
  });

  it("fails a picture larger than 4096 px", () => {
    expect(problems((f) => (f["plates/a/plate.jpg"] = jpeg(5000, 2817)))).toMatch(/plate\.jpg.*5000.*4096/);
  });

  it("fails a timing file that does not match its text", () => {
    const out = problems((f) => (f["page.timing.json"] = text({ duration: 5, anchors: [[0.5, 0], [3, 40]] })));
    expect(out).toMatch(/page\.timing\.json.*word 40.*6 words/);
  });

  it("fails depth that is not 16-bit greyscale, or not in the picture's proportions", () => {
    expect(problems((f) => (f["plates/a/depth.png"] = png(960, 541, 8)))).toMatch(/depth\.png.*16-bit/);
    expect(problems((f) => (f["plates/a/depth.png"] = png(960, 960)))).toMatch(/depth\.png.*proportions/);
  });

  it("fails a plate whose stated size does not match its picture", () => {
    const out = problems((f) => (f["plates/a/plate.jpg"] = jpeg(1600, 1600)));
    expect(out).toMatch(/widthCm.*heightCm/);
  });

  it("fails a plate that is missing from the list of plates, and a listed plate with no folder", () => {
    expect(problems((f) => { f["plates.json"] = text({ plates: [] }); })).toMatch(/plates\.json.*"a"/);
    expect(problems((f) => { f["plates.json"] = text({ plates: ["a", "ghost"] }); })).toMatch(/plates\.json.*"ghost"/);
    expect(problems((f) => { delete f["plates.json"]; })).toMatch(/plates\.json is missing/);
    expect(problems((f) => { f["plates.json"] = text({ plates: "a" }); })).toMatch(/plates\.json.*list/);
    expect(problems((f) => { f["plates.json"] = text({}); })).toMatch(/plates\.json.*list/);
  });

  const withMeta = (change: (meta: Record<string, unknown>) => void) => (f: Record<string, Uint8Array>): void => {
    const meta = JSON.parse(new TextDecoder().decode(f["plates/a/meta.json"]));
    change(meta);
    f["plates/a/meta.json"] = text(meta);
  };
  /** A second plate, so that links have somewhere to lead. */
  const second = (f: Record<string, Uint8Array>): void => {
    f["plates/b/meta.json"] = text({ id: "b", title: "Q", artist: "Y", year: 1822, image: "plate.jpg", widthCm: 264, heightCm: 210, scene: "relief", placeholder: true });
    f["plates/b/plate.jpg"] = jpeg(1920, 1527);
    f["plates.json"] = text({ plates: ["a", "b"] });
  };

  it("passes a plate that links to another, with its own shape and a clip", () => {
    expect(problems((f) => {
      second(f);
      f["plates/a/voice.wav"] = new Uint8Array([1]);
      withMeta((m) => { m.links = [{ to: "b", label: "The same day, from the other side." }]; m.coverageDeg = 78; m.narration = "voice.wav"; })(f);
    })).toBe("");
  });

  /** A stand-in for a prepared clip: the start of an MP4, and the entry that goes with it. */
  const clip = (): Uint8Array => new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 1, 2, 3, 4]);
  const walkin = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
    file: "walkin.mp4", seconds: 10, fps: 30, width: 1248, height: 720,
    rect: { x: 0.0125, y: 0, width: 0.975, height: 1 }, match: 0.9, bytes: 16, sha256: "abc",
    label: "Step past the frame", caption: "A world model continues the painting from here.", credit: "Generated with a world model, from the painting.",
    ...over,
  });
  const withWalkin = (over: Record<string, unknown> = {}, bytes: Uint8Array | null = clip()) => (f: Record<string, Uint8Array>): void => {
    if (bytes) f["plates/a/walkin.mp4"] = bytes;
    withMeta((m) => { m.walkin = walkin(over); })(f);
  };

  it("passes a plate with a walk-in whose clip is the one that was prepared", () => {
    expect(problems(withWalkin())).toBe("");
  });

  it("fails a walk-in whose clip is missing, is not an MP4, or is too large to send", () => {
    expect(problems(withWalkin({}, null))).toMatch(/walkin\.file names "walkin\.mp4", which is missing/);
    expect(problems(withWalkin({}, new Uint8Array(16).fill(7)))).toMatch(/walkin\.mp4 is not an MP4/);
    const large = new Uint8Array(8_000_001);
    large.set(clip());
    expect(problems(withWalkin({ bytes: large.length }, large))).toMatch(/walkin\.mp4 is 8\.0 MB; a clip may be 8 MB at the most/);
  });

  it("fails a walk-in whose clip is not the one its entry was measured from", () => {
    expect(problems(withWalkin({ bytes: 999 }))).toMatch(/is not the clip this entry was made from/);
    expect(problems(withWalkin({ bytes: undefined }))).toMatch(/bytes and sha256/);
    // Where the hash can be had, the same size is not enough.
    const source = content(withWalkin());
    const hashed = { ...source, digest: (path: string): string | null => (path === "plates/a/walkin.mp4" ? "not-abc" : null) };
    expect(checkContent(hashed).join("\n")).toMatch(/is not the clip this entry was made from/);
    expect(checkContent({ ...source, digest: () => "abc" }).join("\n")).toBe("");
  });

  it("fails a walk-in entry that breaks a rule: no caption, no credit, a place outside the picture", () => {
    expect(problems(withWalkin({ caption: "" }))).toMatch(/plates\/a\/meta\.json: walkin: there is no caption/);
    expect(problems(withWalkin({ credit: undefined }))).toMatch(/walkin: there is no credit/);
    expect(problems(withWalkin({ rect: { x: 0.5, y: 0, width: 0.9, height: 1 } }))).toMatch(/inside the picture/);
  });

  it("fails a link that leads nowhere, has no label, or is one too many", () => {
    expect(problems(withMeta((m) => { m.links = [{ to: "b", label: "Onward." }]; }))).toMatch(/links.*"b"/);
    expect(problems((f) => { second(f); withMeta((m) => { m.links = [{ to: "b" }]; })(f); })).toMatch(/label/);
    expect(problems((f) => { second(f); withMeta((m) => { m.links = [{ to: "b", label: "One." }, { to: "b", label: "Two." }]; })(f); })).toMatch(/2 links/);
    expect(problems(withMeta((m) => { m.links = "b"; }))).toMatch(/links must be a list/);
  });

  it("fails a shape override that is out of range, and a clip that is missing", () => {
    expect(problems(withMeta((m) => { m.coverageDeg = 400; }))).toMatch(/coverageDeg/);
    expect(problems(withMeta((m) => { m.near = 9; m.far = 4; }))).toMatch(/near/);
    // A lone override is checked against the shared distance it will be paired with.
    expect(checkContent(content(withMeta((m) => { m.near = 20; })), { D0: 3, near: 2.4, far: 15, coverageDeg: 110 }).join()).toMatch(/near/);
    expect(problems(withMeta((m) => { m.narration = "voice.wav"; }))).toMatch(/narration names "voice.wav", which is missing/);
  });

  it("fails a real picture with no credit, and passes a placeholder without one", () => {
    // The fixture's plate is a real picture: it needs to say where it came from.
    expect(problems(withMeta((m) => { delete m.credit; }))).toMatch(/meta\.json.*credit/);
    expect(problems(withMeta((m) => { delete m.credit; m.placeholder = true; }))).toBe("");
    expect(problems(withMeta((m) => { m.credit = "   "; }))).toMatch(/credit/);
  });

  it("fails a world plate that names no world file, or one that is missing", () => {
    expect(problems(withMeta((m) => { m.scene = "world"; }))).toMatch(/world/);
    expect(problems(withMeta((m) => { m.scene = "world"; m.world = { file: "scene.spz" }; }))).toMatch(/world\.file names "scene.spz", which is missing/);
    expect(problems((f) => { f["plates/a/scene.spz"] = new Uint8Array([1]); withMeta((m) => { m.scene = "world"; m.world = { file: "scene.spz" }; })(f); })).toBe("");
  });

  it("reports every problem, not just the first", () => {
    const out = checkContent(content((f) => {
      delete f["page.wav"];
      f["plates/a/notes.json"] = text([{ ...NOTES[0], source: "" }]);
    }));
    expect(out.length).toBe(2);
  });
});
