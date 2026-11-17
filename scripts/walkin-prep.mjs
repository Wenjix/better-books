// Makes a world-model clip ready to be a plate's walk-in.
//
//   npm run walkin:prep -- <clip> [options]
//
//   --plate <id>     the plate the clip carries on from (default: the book's own)
//   --seconds <n>    keep only the first n seconds (default: all of it)
//   --crf <n>        H.264 quality: lower is finer and larger (default 23)
//   --out <name>     the file's name in the plate's folder (default walkin.mp4)
//   --force          go on even if the first frame does not match the plate's picture
//
// It crops the black bars, drops the sound and the tags, encodes the clip into
// the plate's folder, and finds where the clip's first frame sits in the
// plate's picture. It prints the "walkin" entry for the plate's meta.json:
// paste it in, then add "label", "caption" and "credit" to it by hand.
//
// It does not judge the clip. Watch it at ?state=walkin&loop=1 and decide.
// Notes go to the error stream, so `> entry.json` keeps only the entry.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pictureBox, placeIn } from "./lib/walkin/place.mjs";
import { encode, evenBox, grey, probe } from "./lib/walkin/video.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && args[at + 1] !== undefined ? args[at + 1] : fallback;
};
const VALUED = ["plate", "seconds", "crf", "out"];
const clip = args.find((arg, i) => !arg.startsWith("--") && !VALUED.includes(args[i - 1]?.slice(2)));
const say = (text) => console.error(text);
const stop = (text) => {
  say(text);
  process.exit(1);
};

if (!clip || flag("help")) stop("Usage: npm run walkin:prep -- <clip> [--plate id] [--seconds n] [--crf n] [--out name] [--force]");
if (!existsSync(clip)) stop(`There is no file at ${clip}.`);

const content = path.join(root, "public", "content");
const plate = option("plate", JSON.parse(readFileSync(path.join(content, "book.json"), "utf8")).plate);
if (!/^[A-Za-z0-9_-]+$/.test(String(plate))) stop(`"${plate}" is not a plate's name.`);
const folder = path.join(content, "plates", plate);
if (!existsSync(path.join(folder, "meta.json"))) stop(`There is no plate "${plate}" in public/content/plates.`);
const meta = JSON.parse(readFileSync(path.join(folder, "meta.json"), "utf8"));
const name = path.basename(option("out", "walkin.mp4"));
if (!name.endsWith(".mp4")) stop("The file must be an .mp4.");
const crf = Number(option("crf", 23));
const wanted = option("seconds") === undefined ? null : Number(option("seconds"));
if (!Number.isFinite(crf) || crf < 0 || crf > 40) stop("--crf must be a number from 0 to 40.");
if (wanted !== null && !(wanted > 0)) stop("--seconds must be a number above 0.");

const source = await probe(clip);
say(`${path.basename(clip)}: ${source.width} x ${source.height}, ${source.fps} frames a second, ${source.seconds.toFixed(2)} s.`);
if (wanted !== null && wanted > source.seconds + 0.05) say(`It is shorter than the ${wanted} s asked for; all of it is kept.`);

// The picture inside the bars.
const first = await grey(clip);
const lit = pictureBox(first);
if (!lit) stop("Its first frame is black: there is nothing to place.");
const box = evenBox(lit);
if (box.width !== source.width || box.height !== source.height) {
  say(`The picture is ${box.width} x ${box.height} inside black bars; the bars are cropped away.`);
}
const picture = { width: box.width, height: box.height, data: new Float32Array(box.width * box.height) };
for (let y = 0; y < box.height; y++) {
  picture.data.set(first.data.subarray((box.y + y) * first.width + box.x, (box.y + y) * first.width + box.x + box.width), y * box.width);
}

// Where that first frame sits in the plate's picture.
const painting = await grey(path.join(folder, meta.image));
const place = placeIn(painting, picture);
say(`Its first frame sits in the picture of "${plate}" at x ${place.x}, y ${place.y}, ${place.width} across and ${place.height} down, and matches it ${place.match} (1 is the same picture).`);
if (place.match < 0.5) {
  say("That is a poor match. The clip may have been made from another picture, or from more of the painting than the plate shows.");
  say(`Make the clip from the plate's own picture, public/content/plates/${plate}/${meta.image}.`);
  if (!flag("force")) stop("Nothing was written. Add --force to go on regardless.");
}

const out = path.join(folder, name);
await encode(clip, out, { box, seconds: wanted, fps: source.fps, crf });
const made = await probe(out);
const bytes = statSync(out).size;
say(`Wrote public/content/plates/${plate}/${name}: ${made.width} x ${made.height}, ${made.seconds.toFixed(2)} s, ${(bytes / 1e6).toFixed(2)} MB.`);
if (bytes > 8e6) say("That is over 8 MB, which the content check refuses. Use fewer seconds, or a higher --crf.");
say(`Paste this into public/content/plates/${plate}/meta.json, and add "label", "caption" and "credit" to it:`);

const entry = {
  file: name,
  seconds: Math.round(made.seconds * 1000) / 1000,
  fps: Math.round(made.fps * 1000) / 1000,
  width: made.width,
  height: made.height,
  rect: { x: place.x, y: place.y, width: place.width, height: place.height },
  match: place.match,
  bytes,
  sha256: createHash("sha256").update(readFileSync(out)).digest("hex"),
};
console.log(`"walkin": ${JSON.stringify(entry, null, 2)}`);
