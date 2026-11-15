import { describe, expect, it } from "vitest";
import { decodeGrey16Png } from "./png16.js";

async function deflate(raw: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A test-side PNG writer that can use any of the five row filters. */
async function encodePng(width: number, height: number, values: number[], opts: { filter?: number; bitDepth?: number; colourType?: number; idatParts?: number; interlace?: number } = {}): Promise<Uint8Array> {
  const { filter = 0, bitDepth = 16, colourType = 0, idatParts = 1, interlace = 0 } = opts;
  const bpp = bitDepth / 8;
  const stride = width * bpp;
  const raw = new Uint8Array((stride + 1) * height);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const row = new Uint8Array(stride);
    for (let x = 0; x < width; x++) {
      const v = values[y * width + x];
      if (bpp === 2) {
        row[x * 2] = v >> 8;
        row[x * 2 + 1] = v & 255;
      } else row[x] = v;
    }
    const out = raw.subarray(y * (stride + 1), (y + 1) * (stride + 1));
    out[0] = filter;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const predictor = [0, a, b, (a + b) >> 1, paeth][filter];
      out[i + 1] = (row[i] - predictor) & 255;
    }
    prev = row;
  }
  const chunk = (type: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + data.length);
    new DataView(out.buffer).setUint32(0, data.length);
    out.set([...type].map((c) => c.charCodeAt(0)), 4);
    out.set(data, 8);
    return out; // the decoder does not check CRCs
  };
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([bitDepth, colourType, 0, 0, interlace], 8);
  const z = await deflate(raw);
  const size = Math.ceil(z.length / idatParts);
  const idats = Array.from({ length: idatParts }, (_, i) => chunk("IDAT", z.subarray(i * size, (i + 1) * size)));
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), ...idats, chunk("IEND", new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    png.set(p, at);
    at += p.length;
  }
  return png;
}

const WIDTH = 7;
const HEIGHT = 5;
const VALUES = Array.from({ length: WIDTH * HEIGHT }, (_, i) => (i * 7919 + 4099) % 65536);

describe("decodeGrey16Png", () => {
  it.each([
    [0, "None"],
    [1, "Sub"],
    [2, "Up"],
    [3, "Average"],
    [4, "Paeth"],
  ])("reads rows written with filter %i (%s)", async (filter) => {
    const image = await decodeGrey16Png(await encodePng(WIDTH, HEIGHT, VALUES, { filter }));
    expect([image.width, image.height]).toEqual([WIDTH, HEIGHT]);
    expect(Array.from(image.data)).toEqual(VALUES);
  });

  it("joins image data that is split across several chunks", async () => {
    const image = await decodeGrey16Png(await encodePng(WIDTH, HEIGHT, VALUES, { filter: 4, idatParts: 3 }));
    expect(Array.from(image.data)).toEqual(VALUES);
  });

  it("refuses an 8-bit file, because 8-bit depth shows as steps", async () => {
    const eightBit = await encodePng(2, 2, [1, 2, 3, 4], { bitDepth: 8 });
    await expect(decodeGrey16Png(eightBit)).rejects.toThrow(/16-bit/);
  });

  it("refuses a file that is not greyscale", async () => {
    const colour = await encodePng(2, 2, [1, 2, 3, 4], { colourType: 2 });
    await expect(decodeGrey16Png(colour)).rejects.toThrow(/greyscale/);
  });

  it("refuses an interlaced file", async () => {
    await expect(decodeGrey16Png(await encodePng(2, 2, [1, 2, 3, 4], { interlace: 1 }))).rejects.toThrow(/interlaced/);
  });

  it("refuses bytes that are not a PNG", async () => {
    await expect(decodeGrey16Png(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]))).rejects.toThrow(/not a PNG/);
  });
});
