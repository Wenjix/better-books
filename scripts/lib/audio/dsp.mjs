// The small amount of sound arithmetic the audio scripts do themselves, on
// one channel of samples between -1 and 1. Decoding and encoding are ffmpeg's.

const db = (ratio) => (ratio > 0 ? 20 * Math.log10(ratio) : -200);
const ratio = (decibels) => 10 ** (decibels / 20);

export function peakDb(samples) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  return db(peak);
}

/** Take away the silence before the sound starts. `keepMs` of run-in is left so the attack is whole. */
export function trimLeadingSilence(samples, sampleRate, { thresholdDb = -45, keepMs = 5 } = {}) {
  const floor = ratio(peakDb(samples) + thresholdDb);
  let first = 0;
  while (first < samples.length && Math.abs(samples[first]) <= floor) first += 1;
  if (first >= samples.length) return samples; // Nothing but silence: leave it for the level check to refuse.
  const from = Math.max(0, first - Math.round((keepMs / 1000) * sampleRate));
  return samples.slice(from);
}

/** Fade in over `inSeconds` and out over `outSeconds`, so a clip starts and ends at nothing. */
export function fade(samples, sampleRate, inSeconds, outSeconds) {
  const out = Float32Array.from(samples);
  const a = Math.min(out.length, Math.round(inSeconds * sampleRate));
  const b = Math.min(out.length, Math.round(outSeconds * sampleRate));
  for (let i = 0; i < a; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / a);
  for (let i = 0; i < b; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / b);
  return out;
}

/** No longer than `seconds`. A shorter clip is left as it is. */
export function fitLength(samples, sampleRate, seconds) {
  const most = Math.round(seconds * sampleRate);
  return samples.length > most ? samples.slice(0, most) : samples;
}

/**
 * The gain, in dB, that brings a clip to its group's level without its peak
 * passing the group's limit. A group that names no loudness goes by peak alone.
 */
export function gainFor(measured, target) {
  const byPeak = target.peak - measured.peak;
  if (target.level === undefined || !Number.isFinite(measured.level)) return byPeak;
  return Math.min(target.level - measured.level, byPeak);
}

export function applyGain(samples, decibels) {
  const g = ratio(decibels);
  return Float32Array.from(samples, (v) => v * g);
}

/**
 * Make a clip loop: fade its last `seconds` into its first `seconds` and drop
 * the tail. The result is shorter by `seconds`, and its last sample is
 * followed, when it wraps, by exactly the sample that followed it before.
 */
export function crossfadeLoop(samples, sampleRate, seconds) {
  const overlap = Math.min(Math.floor(samples.length / 3), Math.round(seconds * sampleRate));
  const length = samples.length - overlap;
  const out = samples.slice(0, length);
  for (let i = 0; i < overlap; i++) {
    const t = i / overlap;
    // Equal power: two unrelated sounds keep their level through the join.
    out[i] = samples[i] * Math.sin((Math.PI / 2) * t) + samples[length + i] * Math.cos((Math.PI / 2) * t);
  }
  return out;
}

/**
 * Hold peaks under `ceilingDb` by turning the gain down round them, and only
 * there. The gain starts to fall a few milliseconds before a peak and comes
 * back slowly after it, so nothing is clipped and nothing clicks. Only gain
 * changes: no sample moves in time, which the narration's timings rely on.
 */
export function limit(samples, sampleRate, ceilingDb, { lookaheadMs = 5, releaseMs = 80 } = {}) {
  const ceiling = ratio(ceilingDb);
  const n = samples.length;
  const ahead = Math.max(1, Math.round((lookaheadMs / 1000) * sampleRate));
  // The gain each sample would need by itself.
  const need = new Float32Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    const level = Math.abs(samples[i]);
    need[i] = level > ceiling ? ceiling / level : 1;
    if (level > ceiling) any = true;
  }
  if (!any) return Float32Array.from(samples);

  // The least gain needed over the next few milliseconds (so it is down in time)...
  const least = new Float32Array(n);
  const queue = []; // indexes with rising `need`: the front is the least in the window
  for (let i = n - 1, end = n - 1; i >= 0; i--) {
    while (queue.length && need[queue[queue.length - 1]] >= need[i]) queue.pop();
    queue.push(i);
    while (queue[0] > i + ahead) queue.shift();
    least[i] = need[queue[0]];
    void end;
  }
  // ...brought down smoothly over the same few milliseconds, and let back up slowly.
  const out = new Float32Array(n);
  const release = 1 - Math.exp(-1 / ((releaseMs / 1000) * sampleRate));
  let sum = 0;
  let gain = 1;
  for (let i = 0; i < n; i++) {
    sum += least[i];
    if (i >= ahead) sum -= least[i - ahead];
    const eased = sum / Math.min(i + 1, ahead);
    const wanted = Math.min(eased, least[i]);
    gain = wanted < gain ? wanted : gain + (wanted - gain) * release;
    out[i] = samples[i] * Math.min(gain, need[i]);
  }
  return out;
}

/**
 * The level of the part of a clip that sounds: RMS over the 50 ms blocks
 * within 25 dB of its loudest. A loudness reading needs more than half a
 * second of sound; a click or a page turn is measured this way instead.
 */
export function activeDb(samples, sampleRate) {
  const block = Math.max(1, Math.round(0.05 * sampleRate));
  const powers = [];
  for (let at = 0; at < samples.length; at += block) {
    const end = Math.min(samples.length, at + block);
    let sum = 0;
    for (let i = at; i < end; i++) sum += samples[i] * samples[i];
    powers.push(sum / (end - at));
  }
  const loudest = Math.max(...powers, 0);
  if (!(loudest > 0)) return -200;
  const sounding = powers.filter((power) => power > loudest * 10 ** (-25 / 10));
  return 10 * Math.log10(sounding.reduce((a, b) => a + b, 0) / sounding.length);
}

/**
 * Bring a clip to a level. `measured` is its level now, by whatever measure
 * its group uses. The gain is whatever reaches `target`, except that the
 * limiter is never asked to hold the peaks down by more than `limitDb`:
 * a very spiky clip is left under its level instead of being squashed.
 */
export function level(samples, sampleRate, { measured, target, peakDb: ceiling, limitDb = 0 }) {
  const gain = Math.min(target - measured, ceiling - peakDb(samples) + limitDb);
  return limit(applyGain(samples, gain), sampleRate, ceiling);
}
