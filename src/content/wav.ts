/**
 * Plain 16-bit PCM WAV, and the arithmetic the content check does on it.
 *
 * The ambient bed ships as WAV because it loops: MP3 and its like pad both
 * ends of a clip, and the padding is heard as a gap every time round. A WAV
 * is exactly its samples, so what is checked here is what will be played.
 */

export interface Wav {
  sampleRate: number;
  channels: number;
  seconds: number;
  /** One channel, -1 to 1. More than one channel is mixed down. */
  samples: Float32Array;
}

const text = (bytes: Uint8Array, at: number): string => String.fromCharCode(...bytes.subarray(at, at + 4));

export function parseWav(bytes: Uint8Array): Wav {
  if (bytes.length < 44 || text(bytes, 0) !== "RIFF" || text(bytes, 8) !== "WAVE") throw new Error("Not a WAV file.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let format: { tag: number; channels: number; rate: number; bits: number } | null = null;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = text(bytes, at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === "fmt ") {
      format = { tag: view.getUint16(body, true), channels: view.getUint16(body + 2, true), rate: view.getUint32(body + 4, true), bits: view.getUint16(body + 14, true) };
    } else if (id === "data") {
      if (!format) throw new Error("WAV file: the data comes before the format.");
      if ((format.tag !== 1 && format.tag !== 0xfffe) || format.bits !== 16) throw new Error(`WAV file: only 16-bit PCM is read here; this one is ${format.bits}-bit, format ${format.tag}.`);
      const frames = Math.floor(Math.min(size, bytes.length - body) / (2 * format.channels));
      const samples = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < format.channels; c++) sum += view.getInt16(body + (i * format.channels + c) * 2, true);
        samples[i] = sum / format.channels / 32768;
      }
      return { sampleRate: format.rate, channels: format.channels, seconds: frames / format.rate, samples };
    }
    at = body + size + (size % 2);
  }
  throw new Error("WAV file: no sound data in it.");
}

/** One channel of samples as a 16-bit PCM WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const put = (at: number, word: string): void => [...word].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  put(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  put(8, "WAVE");
  put(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  put(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), true);
  return bytes;
}

const db = (ratio: number): number => (ratio > 0 ? 20 * Math.log10(ratio) : -200);

/** The loudest sample, in dB below full scale. */
export function peakDb(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  return db(peak);
}

/** The average level, in dB below full scale. */
export function rmsDb(samples: Float32Array, from = 0, to = samples.length): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i] * samples[i];
  return db(Math.sqrt(sum / Math.max(1, to - from)));
}

export interface Seam {
  /** True if the end runs into the start with nothing to hear. */
  clean: boolean;
  /** Why not, if not. */
  reason?: string;
  /** The step from the last sample to the first, and the step that is usual between neighbours in this file. */
  jump: number;
  typicalStep: number;
  /** How much louder the last 100 ms is than the first, dB. */
  levelDb: number;
}

/**
 * Whether a clip can loop without a click or a gap. Three things are checked
 * at the join of the last sample to the first:
 *   - the step across it is no larger than the steps found inside the clip;
 *   - the level just before it is close to the level just after;
 *   - neither side of it is silence while the rest of the clip is not.
 */
export function loopSeam(samples: Float32Array, sampleRate: number): Seam {
  const n = samples.length;
  const window = Math.max(8, Math.round(0.1 * sampleRate));
  if (n < window * 4) return { clean: false, reason: "The clip is too short to loop.", jump: 0, typicalStep: 0, levelDb: 0 };

  // Steps between neighbours: the largest that is still usual (99.9th percentile).
  const steps = new Float32Array(n - 1);
  for (let i = 0; i < n - 1; i++) steps[i] = Math.abs(samples[i + 1] - samples[i]);
  const sorted = Float32Array.from(steps).sort();
  const typicalStep = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.999))];
  const jump = Math.abs(samples[0] - samples[n - 1]);

  const head = rmsDb(samples, 0, window);
  const tail = rmsDb(samples, n - window, n);
  const whole = rmsDb(samples);
  const levelDb = tail - head;
  const seam = { jump, typicalStep, levelDb };

  if (jump > typicalStep * 1.5 + 1e-4) return { ...seam, clean: false, reason: `There is a jump at the join: ${jump.toFixed(4)} against a usual step of ${typicalStep.toFixed(4)}.` };
  if (Math.min(head, tail) < whole - 18) return { ...seam, clean: false, reason: `The clip is nearly silent at one end (${head.toFixed(1)} dB at the start, ${tail.toFixed(1)} dB at the end, ${whole.toFixed(1)} dB overall): a gap every time round.` };
  if (Math.abs(levelDb) > 6) return { ...seam, clean: false, reason: `The level changes at the join: the end is ${levelDb.toFixed(1)} dB against the start.` };
  return { ...seam, clean: true };
}
