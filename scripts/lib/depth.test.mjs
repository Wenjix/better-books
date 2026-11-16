import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeGrey16Png } from "../../src/content/png16.ts";
import { convertDepth, describeDepth, percentile } from "./depth.mjs";
import { readDepthExr, writeFloatExr } from "./exr.mjs";

describe("describeDepth with a sky at infinity", () => {
  it("counts infinity as the largest value when comparing the top with the bottom", () => {
    const inf = Number.POSITIVE_INFINITY;
    const stats = describeDepth(new Float32Array([inf, inf, 5, 5]), 2, 2);
    expect(stats.topMedian).toBe(inf);
    expect(stats.bottomMedian).toBe(5);
    expect(stats.max).toBe(5); // the finite range is still reported on its own
  });
  it("gives no top or bottom value for a band that holds no numbers at all", () => {
    const stats = describeDepth(new Float32Array([Number.NaN, Number.NaN, 4, 5]), 2, 2);
    expect(stats.topMedian).toBeNaN();
  });
});

describe("percentile", () => {
  it("picks values by rank", () => {
    const values = Float32Array.from({ length: 101 }, (_, i) => i);
    expect(percentile(values, 0)).toBe(0);
    expect(percentile(values, 50)).toBe(50);
    expect(percentile(values, 98)).toBe(98);
  });
});

describe("describeDepth", () => {
  it("reports the range and percentiles, and counts values that are not numbers", () => {
    const data = new Float32Array([1, 2, 3, 4, Number.NaN, Number.POSITIVE_INFINITY]);
    const stats = describeDepth(data, 3, 2);
    expect(stats.min).toBe(1);
    expect(stats.max).toBe(4);
    expect(stats.nonFinite).toBe(2);
    expect(stats.p2).toBeGreaterThanOrEqual(1);
    expect(stats.p98).toBeLessThanOrEqual(4);
  });
  it("compares the top of the picture with the bottom, to hint at which way depth runs", () => {
    // Top row large, bottom row small: in a landscape that reads as larger = farther.
    const stats = describeDepth(new Float32Array([9, 9, 1, 1]), 2, 2);
    expect(stats.topMedian).toBe(9);
    expect(stats.bottomMedian).toBe(1);
  });
});

// A 4 x 3 depth image. Row 0 is the top of the picture.
const W = 4;
const H = 3;
const Z = Float32Array.from([10, 10, 10, 10, 5, 6, 7, 8, 1, 2, 3, 4]);

describe("readDepthExr", () => {
  it("reads a channel named Z, top row first", () => {
    const exr = readDepthExr(writeFloatExr(W, H, { Z }));
    expect([exr.width, exr.height, exr.channel]).toEqual([W, H, "Z"]);
    expect(Array.from(exr.data)).toEqual(Array.from(Z));
  });
  it("reads a channel with a long name", () => {
    const exr = readDepthExr(writeFloatExr(W, H, { depth: Z }));
    expect(exr.channel).toBe("depth");
    expect(Array.from(exr.data)).toEqual(Array.from(Z));
  });
  it("reads a luminance channel", () => {
    expect(Array.from(readDepthExr(writeFloatExr(W, H, { Y: Z })).data)).toEqual(Array.from(Z));
  });
  it("takes the named channel from a file that has several", () => {
    const other = new Float32Array(W * H).fill(0.5);
    const exr = readDepthExr(writeFloatExr(W, H, { B: other, G: other, R: other, Z }), "Z");
    expect(Array.from(exr.data)).toEqual(Array.from(Z));
  });
  it("reads a ZIP-compressed file that spans several chunks", () => {
    const width = 5;
    const height = 37; // three chunks of sixteen lines
    const tall = Float32Array.from({ length: width * height }, (_, i) => Math.sin(i) * 100);
    const exr = readDepthExr(writeFloatExr(width, height, { depth: tall }, "zip"));
    expect(exr.compression).toBe("ZIP");
    expect(Array.from(exr.data)).toEqual(Array.from(tall));
  });
  it("lists the channels when it cannot tell which one is depth", () => {
    const other = new Float32Array(W * H);
    expect(() => readDepthExr(writeFloatExr(W, H, { depth: Z, mask: other }))).toThrow(/depth, mask/);
  });
});

describe("convertDepth", () => {
  it("writes a 16-bit PNG the build can read, stretched between the 2nd and 98th percentiles", async () => {
    const data = Float32Array.from({ length: 1000 }, (_, i) => i); // 0..999
    const { png, entry, low, high } = convertDepth(data, 100, 10, {});
    expect(entry).toEqual({ file: "depth.png", bits: 16, whiteIsFar: true });
    const image = await decodeGrey16Png(png);
    expect([image.width, image.height]).toEqual([100, 10]);
    expect(image.data[0]).toBe(0); // below the 2nd percentile: clamped
    expect(image.data[999]).toBe(65535); // above the 98th: clamped
    const mid = Math.round(((500 - low) / (high - low)) * 65535);
    expect(Math.abs(image.data[500] - mid)).toBeLessThanOrEqual(1);
  });
  it("turns the values over when asked to flip", async () => {
    const data = Float32Array.from({ length: 1000 }, (_, i) => i);
    const image = await decodeGrey16Png(convertDepth(data, 100, 10, { flip: true }).png);
    expect(image.data[0]).toBe(65535);
    expect(image.data[999]).toBe(0);
  });
});

describe("the depth maps that ship with the plates", () => {
  it.each(["test"])("plate %s has a 16-bit depth map the build can read, with far sky at the top", async (id) => {
    const image = await decodeGrey16Png(new Uint8Array(readFileSync(`public/content/plates/${id}/depth.png`)));
    expect(image.width * image.height).toBe(image.data.length);
    expect(Math.min(...image.data.subarray(0, 2000))).toBeGreaterThan(60000);
    expect(image.data[image.data.length - 1]).toBeLessThan(20000);
  });

  it("Hess has linear depth with the sky farther than the foreground", async () => {
    const meta = JSON.parse(readFileSync("public/content/plates/hess/meta.json", "utf8"));
    const image = await decodeGrey16Png(new Uint8Array(readFileSync(`public/content/plates/hess/${meta.depth.file}`)));
    expect(meta.depth.encoding).toBe("depth");
    expect([image.width, image.height]).toEqual([1280, 720]);
    const stats = describeDepth(image.data, image.width, image.height);
    expect(stats.topMedian).toBeGreaterThan(stats.bottomMedian);
  });
});
