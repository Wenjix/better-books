/**
 * Reads a 16-bit greyscale PNG at full precision.
 *
 * The browser's own image decoding hands back 8 bits per channel, and 8-bit
 * depth shows up in the relief as steps. So depth maps are decoded here: the
 * PNG chunks are read by hand, the browser inflates the pixel data, and the
 * row filters are undone in a loop.
 */

export interface Grey16 {
  width: number;
  height: number;
  /** Row by row from the top, one value per pixel. */
  data: Uint16Array;
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const BYTES_PER_PIXEL = 2;

export async function decodeGrey16Png(input: ArrayBuffer | Uint8Array): Promise<Grey16> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < SIGNATURE.length || SIGNATURE.some((b, i) => bytes[i] !== b)) {
    throw new Error("Depth map: not a PNG file.");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  const pixelChunks: Uint8Array[] = [];
  for (let offset = SIGNATURE.length; offset + 8 <= bytes.length; ) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      const [bitDepth, colourType, , , interlace] = data.subarray(8);
      if (bitDepth !== 16) {
        throw new Error(`Depth map: must be 16-bit, but this file is ${bitDepth}-bit. 8-bit depth shows as steps.`);
      }
      if (colourType !== 0) {
        throw new Error("Depth map: must be greyscale, with no colour or alpha channel.");
      }
      if (interlace !== 0) {
        throw new Error("Depth map: interlaced PNGs are not supported. Save it without interlacing.");
      }
    } else if (type === "IDAT") {
      pixelChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  if (width === 0 || height === 0 || pixelChunks.length === 0) {
    throw new Error("Depth map: the PNG has no image data.");
  }

  const inflated = new Response(
    new Blob(pixelChunks as BlobPart[]).stream().pipeThrough(new DecompressionStream("deflate")),
  );
  const raw = new Uint8Array(await inflated.arrayBuffer());
  const stride = width * BYTES_PER_PIXEL;
  if (raw.length !== (stride + 1) * height) {
    throw new Error("Depth map: the PNG image data is the wrong length.");
  }

  // Undo the row filters in place. Each row starts with a byte naming its filter.
  const data = new Uint16Array(width * height);
  let previous = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    const row = raw.subarray(start + 1, start + 1 + stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= BYTES_PER_PIXEL ? row[i - BYTES_PER_PIXEL] : 0;
      const up = previous[i];
      const upLeft = i >= BYTES_PER_PIXEL ? previous[i - BYTES_PER_PIXEL] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const dLeft = Math.abs(p - left);
        const dUp = Math.abs(p - up);
        const dUpLeft = Math.abs(p - upLeft);
        predictor = dLeft <= dUp && dLeft <= dUpLeft ? left : dUp <= dUpLeft ? up : upLeft;
      }
      row[i] = (row[i] + predictor) & 255;
    }
    for (let x = 0; x < width; x++) {
      data[y * width + x] = (row[x * 2] << 8) | row[x * 2 + 1];
    }
    previous = row;
  }
  return { width, height, data };
}
