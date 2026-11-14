// Stand-in assets, so the build runs end to end before the real ones exist.
//
//   node scripts/make-placeholders.mjs           write only what is missing
//   node scripts/make-placeholders.mjs --force   rewrite all of them
//
// Writes, under public/content:
//   page.wav           silence, as long as the page takes to read aloud
//   page.timing.json   an even reading pace, one anchor per sentence
//   plates/<id>/plate.jpg   a plain gradient at the painting's proportions
//
// Replace each file with the real thing under the same name. Do not run this
// with --force afterwards: it would overwrite a real recording or scan.
// The plate image needs macOS `sips` to turn a PNG into a JPEG.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const content = path.join(root, "public", "content");
const force = process.argv.includes("--force");

const WORDS_PER_MINUTE = 150;
const LEAD_IN = 0.6; // seconds of quiet before the first word
const TAIL = 0.8; // and after the last
const SAMPLE_RATE = 4000;

function write(file, data, what) {
  if (existsSync(file) && !force) {
    console.log(`kept     ${path.relative(root, file)} (already there)`);
    return;
  }
  writeFileSync(file, data);
  console.log(`wrote    ${path.relative(root, file)} (${what})`);
}

// --- Narration timing and silence -----------------------------------------

const book = JSON.parse(readFileSync(path.join(content, "book.json"), "utf8"));
const text = book.page.paragraphs.join(" ");
const words = text.split(/\s+/).filter(Boolean);
const speaking = (words.length / WORDS_PER_MINUTE) * 60;
const duration = Math.round((LEAD_IN + speaking + TAIL) * 10) / 10;

// One anchor at the first word of each sentence, placed by how much text came before it.
const anchors = [];
let chars = 0;
const totalChars = words.join(" ").length;
words.forEach((word, index) => {
  const startsSentence = index === 0 || /[.!?]["”’)]?$/.test(words[index - 1]);
  if (startsSentence) {
    anchors.push([Math.round((LEAD_IN + (chars / totalChars) * speaking) * 100) / 100, index]);
  }
  chars += word.length + 1;
});

write(
  path.join(content, book.page.timing),
  `${JSON.stringify({ placeholder: true, duration, anchors }, null, 2)}\n`,
  `${words.length} words at ${WORDS_PER_MINUTE} a minute, ${duration} s`,
);

const samples = Math.round(duration * SAMPLE_RATE);
const wav = Buffer.alloc(44 + samples, 0x80); // 8-bit PCM silence is 0x80
wav.write("RIFF", 0, "ascii");
wav.writeUInt32LE(36 + samples, 4);
wav.write("WAVEfmt ", 8, "ascii");
wav.writeUInt32LE(16, 16); // fmt chunk size
wav.writeUInt16LE(1, 20); // PCM
wav.writeUInt16LE(1, 22); // mono
wav.writeUInt32LE(SAMPLE_RATE, 24);
wav.writeUInt32LE(SAMPLE_RATE, 28); // bytes per second
wav.writeUInt16LE(1, 32); // block align
wav.writeUInt16LE(8, 34); // bits per sample
wav.write("data", 36, "ascii");
wav.writeUInt32LE(samples, 40);
write(path.join(content, book.page.audio), wav, `${duration} s of silence`);

// --- Plate image ----------------------------------------------------------

function png(width, height, pixelAt) {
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
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

function makePlate(id) {
  const dir = path.join(content, "plates", id);
  const file = path.join(dir, "plate.jpg");
  if (existsSync(file) && !force) {
    console.log(`kept     ${path.relative(root, file)} (already there)`);
    return;
  }
  const meta = JSON.parse(readFileSync(path.join(dir, "meta.json"), "utf8"));
  const width = 1600;
  const height = Math.round((width * meta.heightCm) / meta.widthCm);
  // A pale sky over dark ground, with a soft band where a horizon would be.
  const sky = [196, 190, 170];
  const haze = [214, 196, 160];
  const ground = [92, 74, 52];
  const image = png(width, height, (u, v) => {
    const base = v < 0.55 ? mix(sky, haze, v / 0.55) : mix(haze, ground, (v - 0.55) / 0.45);
    const vignette = 1 - 0.25 * ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 2;
    return base.map((c) => Math.max(0, Math.min(255, Math.round(c * vignette))));
  });
  const scratch = mkdtempSync(path.join(tmpdir(), "plate-"));
  try {
    const source = path.join(scratch, "plate.png");
    writeFileSync(source, image);
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "85", source, "--out", file], {
      stdio: "ignore",
    });
    console.log(`wrote    ${path.relative(root, file)} (${width} x ${height} gradient)`);
  } catch (err) {
    console.error(`could not write ${path.relative(root, file)}: this step needs macOS sips. ${err.message}`);
    process.exitCode = 1;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

makePlate(book.plate);
