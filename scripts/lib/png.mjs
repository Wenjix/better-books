// PNG writers for the offline scripts. Node only.
import { crc32, deflateSync } from "node:zlib";

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
  return out;
}

function assemble(width, height, bitDepth, colourType, raw) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([bitDepth, colourType, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** 8-bit RGB. `pixelAt(u, v)` returns [r, g, b], with u and v running 0..1 from the top left. */
export function encodeRgbPng(width, height, pixelAt) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelAt(x / (width - 1), y / (height - 1));
      raw[row + 1 + x * 3] = r;
      raw[row + 2 + x * 3] = g;
      raw[row + 3 + x * 3] = b;
    }
  }
  return assemble(width, height, 8, 2, raw);
}

/** 16-bit greyscale from a Uint16Array, rows from the top. Rows use the Sub filter, which suits smooth depth. */
export function encodeGrey16Png(width, height, values) {
  const stride = width * 2;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    raw[row] = 1; // Sub: each byte minus the same byte of the pixel to its left
    let previous = 0;
    for (let x = 0; x < width; x++) {
      const value = values[y * width + x];
      raw[row + 1 + x * 2] = ((value >> 8) - (previous >> 8)) & 255;
      raw[row + 2 + x * 2] = ((value & 255) - (previous & 255)) & 255;
      previous = value;
    }
  }
  return assemble(width, height, 16, 0, raw);
}
