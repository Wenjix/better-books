// Turns a float EXR depth map into the 16-bit PNG the build reads.
//
//   npm run depth -- <file.exr> [options]
//
//   --plate <id>      write public/content/plates/<id>/depth.png and put the
//                     "depth" entry into that plate's meta.json
//   --out <file.png>  write here instead (default: next to the EXR; with
//                     --plate it must stay inside the plate's folder)
//   --channel <name>  which EXR channel holds depth, if the file has several
//   --flip            the source has LARGER = NEARER; turn it over
//   --low <n> --high <n>   normalise between these values instead of the
//                     2nd and 98th percentiles
//
// The script does not know the file's units or which way depth runs. It
// prints what it finds, and a guess; check the guess against the picture.
// The output is always written with white = far.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { convertDepth, describeDepth } from "./lib/depth.mjs";
import { readDepthExr } from "./lib/exr.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
const flag = (name) => args.includes(`--${name}`);
const input = args.find((a, i) => !a.startsWith("--") && !(args[i - 1] ?? "").match(/^--(plate|out|channel|low|high)$/));

if (!input) {
  console.error("Usage: npm run depth -- <file.exr> [--plate <id>] [--out <file.png>] [--channel <name>] [--flip] [--low <n> --high <n>]");
  process.exit(1);
}

const number = (value) => (value === undefined ? undefined : Number(value));
const show = (n) => (Number.isFinite(n) ? Number(n.toPrecision(6)).toString() : String(n));

try {
  const exr = readDepthExr(new Uint8Array(readFileSync(input)), option("channel"));
  const stats = describeDepth(exr.data, exr.width, exr.height);
  const flip = flag("flip");

  console.log(`${path.basename(input)}`);
  console.log(`  size          ${exr.width} x ${exr.height}  (aspect ${show(exr.width / exr.height)})`);
  console.log(`  channels      ${exr.channels.join(", ")}   using: ${exr.channel}`);
  console.log(`  compression   ${exr.compression}`);
  console.log(`  min / max     ${show(stats.min)} / ${show(stats.max)}`);
  console.log(`  mean, median  ${show(stats.mean)}, ${show(stats.median)}`);
  console.log(`  2nd / 98th    ${show(stats.p2)} / ${show(stats.p98)}   percentiles`);
  console.log(`  zeros         ${stats.zeros}`);
  console.log(`  not finite    ${stats.nonFinite}${stats.nonFinite ? "   (written as far)" : ""}`);
  console.log(`  top rows      median ${show(stats.topMedian)}`);
  console.log(`  bottom rows   median ${show(stats.bottomMedian)}`);

  const topIsLarger = stats.topMedian > stats.bottomMedian;
  if (Number.isNaN(stats.topMedian) || Number.isNaN(stats.bottomMedian) || stats.topMedian === stats.bottomMedian) {
    console.log("  direction     the top and bottom rows give no hint which way depth runs.");
  } else {
    console.log(
      `  direction     the top of the picture has ${topIsLarger ? "LARGER" : "SMALLER"} values than the bottom. ` +
        `If the top is sky or distance, then ${topIsLarger ? "larger = farther (no --flip needed)" : "larger = nearer (use --flip)"}.`,
    );
    if (topIsLarger === flip) {
      console.log(`  WARNING       that guess disagrees with ${flip ? "--flip" : "running without --flip"}. Look at the output before using it.`);
    }
  }
  if (stats.max > 0 && stats.max <= 1.001 && stats.min >= 0) {
    console.log("  units         values lie in 0..1: this looks normalised, not metres.");
  }

  const converted = convertDepth(exr.data, exr.width, exr.height, { flip, low: number(option("low")), high: number(option("high")) });
  console.log(`  normalised    ${show(converted.low)} to ${show(converted.high)}${flip ? ", flipped" : ""}; values outside are clamped`);

  const plate = option("plate");
  const plateDir = plate ? path.join(root, "public", "content", "plates", plate) : null;
  if (plateDir && !existsSync(path.join(plateDir, "meta.json"))) {
    throw new Error(`No plate "${plate}": ${path.relative(root, plateDir)}/meta.json does not exist.`);
  }
  const out = option("out");
  const output = out
    ? path.resolve(out)
    : plateDir
      ? path.join(plateDir, "depth.png")
      : input.replace(/\.exr$/i, "") + ".depth.png";
  if (plateDir && out) {
    // The meta.json entry must name the file that was actually written, or the
    // build looks for depth.png and does not find it.
    const rel = path.relative(plateDir, output);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new Error(`with --plate, --out must name a file inside ${path.relative(root, plateDir)}.`);
    }
    converted.entry.file = rel.split(path.sep).join("/");
  }
  writeFileSync(output, converted.png);
  console.log(`  wrote         ${path.relative(process.cwd(), output)}  (${converted.png.length} bytes, 16-bit greyscale, white = far)`);

  if (plateDir) {
    const metaFile = path.join(plateDir, "meta.json");
    const meta = JSON.parse(readFileSync(metaFile, "utf8"));
    meta.depth = converted.entry;
    writeFileSync(metaFile, `${JSON.stringify(meta, null, 2)}\n`);
    console.log(`  updated       ${path.relative(process.cwd(), metaFile)}`);
    const plateAspect = meta.widthCm / meta.heightCm;
    if (Math.abs(plateAspect / (exr.width / exr.height) - 1) > 0.01) {
      console.log(`  WARNING       the plate is ${show(plateAspect)} wide for its height and this depth map is ${show(exr.width / exr.height)}. They must share the same framing.`);
    }
  } else {
    console.log(`  depth entry   "depth": ${JSON.stringify(converted.entry)}`);
  }
} catch (err) {
  console.error(`depth: ${err.message}`);
  process.exit(1);
}
