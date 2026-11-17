// Reading and encoding pictures and clips, by ffmpeg. The arithmetic is in place.mjs.

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const BIG = 256 * 1024 * 1024;

/** Size, frame rate and length of a clip's picture track. A still picture has one frame and no length. */
export async function probe(file) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries", "stream=width,height,r_frame_rate,nb_read_packets:format=duration", "-of", "json", file]);
  const { streams = [], format = {} } = JSON.parse(stdout);
  const stream = streams[0];
  if (!stream) throw new Error(`${file}: no picture in it.`);
  const [over, under] = String(stream.r_frame_rate ?? "0/1").split("/").map(Number);
  const fps = under ? over / under : 0;
  const frames = Number(stream.nb_read_packets) || 0;
  return { width: stream.width, height: stream.height, fps, frames, seconds: fps > 0 && frames > 1 ? frames / fps : Number(format.duration) || 0 };
}

/** The first frame of a clip, or a still picture, in grey: one number a pixel, rows from the top. */
export async function grey(file) {
  const { width, height } = await probe(file);
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"], { encoding: "buffer", maxBuffer: BIG });
  if (stdout.byteLength < width * height) throw new Error(`${file}: its first frame could not be read.`);
  return { data: Float32Array.from(stdout.subarray(0, width * height)), width, height };
}

/**
 * A box that H.264 can hold: even on every side. A column or a row is given
 * up, never added, so no black edge comes back in.
 */
export function evenBox(box) {
  const x = box.x + (box.x % 2);
  const y = box.y + (box.y % 2);
  const width = box.width - (x - box.x);
  const height = box.height - (y - box.y);
  return { x, y, width: width - (width % 2), height: height - (height % 2) };
}

/**
 * The clip as the build plays it: the picture inside `box`, the first
 * `seconds` of it, no sound, no tags, H.264 in an MP4 that can start playing
 * before it has all arrived.
 */
export async function encode(file, out, { box, seconds, fps, crf }) {
  await run("ffmpeg", [
    "-v", "error", "-y", "-i", file,
    ...(seconds ? ["-t", String(seconds)] : []),
    "-vf", `crop=${box.width}:${box.height}:${box.x}:${box.y}`,
    "-an", "-sn", "-map_metadata", "-1", "-map_chapters", "-1",
    "-c:v", "libx264", "-profile:v", "high", "-level", "4.0", "-pix_fmt", "yuv420p",
    "-crf", String(crf), "-preset", "slow", "-g", String(Math.max(1, Math.round(fps))),
    "-movflags", "+faststart", "-fflags", "+bitexact", "-flags:v", "+bitexact",
    out,
  ], { maxBuffer: BIG });
}
