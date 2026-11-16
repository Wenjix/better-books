// Decoding, encoding and measuring, by ffmpeg. Everything else is in dsp.mjs.

import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const BIG = 512 * 1024 * 1024;

/** One channel of samples from any sound file, at `sampleRate`. */
export async function decode(file, sampleRate) {
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-ac", "1", "-ar", String(sampleRate), "-"], { encoding: "buffer", maxBuffer: BIG });
  return new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 4)).slice();
}

/** Samples through ffmpeg, to a file or back as samples. `args` go between the input and the output. */
function pipe(samples, sampleRate, args, output) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(sampleRate), "-ac", "1", "-i", "-", ...args, output], { stdio: ["pipe", "pipe", "pipe"] });
    const out = [];
    let said = "";
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => (said += chunk));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`ffmpeg failed: ${said.slice(0, 400)}`))));
    child.stdin.on("error", () => {});
    child.stdin.end(Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength));
  });
}

/** Write samples as mono MP3. */
export const encodeMp3 = (samples, sampleRate, file, bitrate) => pipe(samples, sampleRate, ["-c:a", "libmp3lame", "-b:a", bitrate, "-ac", "1"], file);

/** Write samples as mono 16-bit WAV at `outRate`. */
export const encodeWavFile = (samples, sampleRate, file, outRate = sampleRate) => pipe(samples, sampleRate, ["-c:a", "pcm_s16le", "-ar", String(outRate), "-ac", "1"], file);

/** Change the sample rate of samples. */
export async function resample(samples, fromRate, toRate) {
  if (fromRate === toRate) return samples;
  const out = await pipe(samples, fromRate, ["-f", "f32le", "-ar", String(toRate), "-ac", "1"], "-");
  return new Float32Array(out.buffer, out.byteOffset, Math.floor(out.byteLength / 4)).slice();
}

/**
 * How loud a file is: integrated loudness (LUFS, the measure broadcasters
 * use), true peak and length. A clip too short for a loudness reading
 * (under about half a second) has `lufs: null`.
 */
export async function measure(file) {
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { maxBuffer: BIG });
  const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
  const lufs = Number((summary.match(/I:\s+(-?[\d.]+|-inf)\s+LUFS/) ?? [])[1]);
  const peak = Number((summary.match(/Peak:\s+(-?[\d.]+|-inf)\s+dBFS/) ?? [])[1]);
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return { lufs: Number.isFinite(lufs) && lufs > -70 ? lufs : null, peakDb: Number.isFinite(peak) ? peak : null, seconds: Number(stdout.trim()) };
}
