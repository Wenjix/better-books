// Statistics and conversion for depth maps. Used by scripts/depth.mjs.
import { encodeGrey16Png } from "./png.mjs";

function finiteSorted(values) {
  const finite = Float32Array.from(values).filter(Number.isFinite);
  return finite.sort();
}

/** The value at percentile `p` (0 to 100), ignoring values that are not finite numbers. */
export function percentile(values, p) {
  const sorted = finiteSorted(values);
  if (sorted.length === 0) return Number.NaN;
  return sorted[Math.round((p / 100) * (sorted.length - 1))];
}

/** The middle value, counting infinities as real extremes. Only NaN is left out. */
function median(values) {
  const numbers = Float32Array.from(values).filter((v) => !Number.isNaN(v)).sort();
  return numbers.length === 0 ? Number.NaN : numbers[Math.round((numbers.length - 1) / 2)];
}

/** Everything worth knowing about a depth image before trusting it. Rows run from the top. */
export function describeDepth(data, width, height) {
  const sorted = finiteSorted(data);
  const at = (p) => sorted[Math.round((p / 100) * (sorted.length - 1))];
  let sum = 0;
  let zeros = 0;
  for (const v of sorted) {
    sum += v;
    if (v === 0) zeros += 1;
  }
  const band = Math.max(1, Math.round(height * 0.1));
  return {
    width,
    height,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    mean: sum / sorted.length,
    median: at(50),
    p2: at(2),
    p98: at(98),
    zeros,
    nonFinite: data.length - sorted.length,
    // In most landscapes the top of the picture is sky (far) and the bottom is foreground (near).
    // A sky is often stored as infinity, so these two keep infinities in.
    topMedian: median(data.subarray(0, band * width)),
    bottomMedian: median(data.subarray((height - band) * width)),
  };
}

/**
 * Normalise between two values (by default the 2nd and 98th percentiles),
 * clamp the rest, and write a 16-bit PNG in which white is far.
 *
 * `flip` is for sources where a larger number means nearer: it turns the
 * values over, so the file still comes out with white as far.
 * Values that are not finite numbers become far.
 */
export function convertDepth(data, width, height, { flip = false, low, high } = {}) {
  const lo = low ?? percentile(data, 2);
  const hi = high ?? percentile(data, 98);
  const span = hi - lo || 1;
  const out = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    let t = Number.isFinite(v) ? Math.min(1, Math.max(0, (v - lo) / span)) : flip ? 0 : 1;
    if (flip) t = 1 - t;
    out[i] = Math.round(t * 65535);
  }
  return {
    png: new Uint8Array(encodeGrey16Png(width, height, out)),
    entry: { file: "depth.png", bits: 16, whiteIsFar: true },
    low: lo,
    high: hi,
  };
}
