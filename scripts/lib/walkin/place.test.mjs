import { describe, expect, it } from "vitest";
import { correlation, pictureBox, placeIn, resize } from "./place.mjs";

/** A picture with something to hold on to at every size: seeded noise, smoothed, so the same every run. */
function picture(width, height, seed = 7) {
  let state = seed;
  const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
  const coarse = new Float32Array(Math.ceil(width / 8 + 2) * Math.ceil(height / 8 + 2)).map(() => random() * 255);
  const across = Math.ceil(width / 8 + 2);
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx = x / 8, gy = y / 8, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
      const at = (i, j) => coarse[j * across + i];
      data[y * width + x] = (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy + random() * 12;
    }
  }
  return { data, width, height };
}

function crop(image, x, y, width, height) {
  const data = new Float32Array(width * height);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) data[j * width + i] = image.data[(y + j) * image.width + x + i];
  return { data, width, height };
}

describe("pictureBox", () => {
  it("finds the picture inside black bars at the sides", () => {
    const frame = { data: new Float32Array(128 * 72), width: 128, height: 72 };
    for (let y = 0; y < 72; y++) for (let x = 2; x < 126; x++) frame.data[y * 128 + x] = 90 + ((x * 7 + y * 3) % 60);
    expect(pictureBox(frame)).toEqual({ x: 2, y: 0, width: 124, height: 72 });
  });

  it("finds it inside bars above and below as well", () => {
    const frame = { data: new Float32Array(100 * 80), width: 100, height: 80 };
    for (let y = 10; y < 70; y++) for (let x = 0; x < 100; x++) frame.data[y * 100 + x] = 120;
    expect(pictureBox(frame)).toEqual({ x: 0, y: 10, width: 100, height: 60 });
  });

  it("takes the whole frame when there are no bars, and refuses a black frame", () => {
    const frame = { data: new Float32Array(40 * 30).fill(100), width: 40, height: 30 };
    expect(pictureBox(frame)).toEqual({ x: 0, y: 0, width: 40, height: 30 });
    expect(pictureBox({ data: new Float32Array(40 * 30), width: 40, height: 30 })).toBeNull();
  });
});

describe("placeIn", () => {
  const painting = picture(640, 360);

  it("finds a clip whose first frame is the painting less a strip at each side", () => {
    // As the service gives it: the painting's middle 97.5% across, its whole height.
    const frame = crop(painting, 8, 0, 624, 360);
    const place = placeIn(painting, frame);
    expect(place.x).toBeCloseTo(0.0125, 2);
    expect(place.y).toBeCloseTo(0, 2);
    expect(place.width).toBeCloseTo(0.975, 2);
    expect(place.height).toBeCloseTo(1, 2);
    expect(place.match).toBeGreaterThan(0.9);
  });

  it("finds a first frame that is a part of the painting, shown larger", () => {
    const part = crop(painting, 160, 60, 320, 180);
    const frame = { data: resize(part.data, 320, 180, 416, 234), width: 416, height: 234 };
    const place = placeIn(painting, frame);
    expect(place.x).toBeCloseTo(160 / 640, 2);
    expect(place.y).toBeCloseTo(60 / 360, 2);
    expect(place.width).toBeCloseTo(0.5, 2);
    expect(place.height).toBeCloseTo(0.5, 2);
    expect(place.match).toBeGreaterThan(0.8);
  });

  it("still places a frame that is softer than the painting, as a model's first frame is", () => {
    const sharp = crop(painting, 8, 0, 624, 360);
    // Soften by going down to half size and back.
    const soft = { data: resize(resize(sharp.data, 624, 360, 312, 180), 312, 180, 624, 360), width: 624, height: 360 };
    const place = placeIn(painting, soft);
    expect(place.x).toBeCloseTo(0.0125, 2);
    expect(place.width).toBeCloseTo(0.975, 2);
    expect(place.match).toBeGreaterThan(0.5);
  });

  it("says so, with a low match, when the frame is not from this painting", () => {
    const other = picture(624, 360, 99);
    expect(placeIn(painting, other).match).toBeLessThan(0.3);
  });
});

describe("correlation", () => {
  it("is 1 for the same picture at another brightness, and near 0 for unrelated ones", () => {
    const a = picture(64, 36, 3).data;
    expect(correlation(a, a.map((v) => v * 0.5 + 20))).toBeCloseTo(1, 5);
    expect(Math.abs(correlation(a, picture(64, 36, 4).data))).toBeLessThan(0.4);
  });
});
