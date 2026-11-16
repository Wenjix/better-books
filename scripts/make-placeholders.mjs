// Stand-in assets, so the build runs end to end before the real ones exist.
//
//   node scripts/make-placeholders.mjs           write only what is missing
//   node scripts/make-placeholders.mjs --force   rewrite all of them
//
// Writes, under public/content:
//   page.wav           silence, as long as the page takes to read aloud
//   page.timing.json   an even reading pace, one anchor per sentence
//   plates/<id>/plate.jpg   a plain landscape at the painting's proportions
//   plates/<id>/depth.png   a matching 16-bit depth map
//                           ...for every plate whose meta.json says "placeholder": true
//   plates/test/            a test plate: bold shapes at three distances
//   plates/test2/           a second, squarer test plate that `test` links to
//
// To stand in for a new painting, write its plates/<id>/meta.json with
// "placeholder": true and run this: no change to the script is needed.
//
// Replace each file with the real thing under the same name. Do not run this
// with --force afterwards: it would overwrite a real recording or scan.
// The plate images need macOS `sips` to turn a PNG into a JPEG.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { encodeGrey16Png, encodeRgbPng } from "./lib/png.mjs";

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

// A real reading has its own timing file, with no "placeholder" in it (npm run narration writes it).
// Once there is one, the narration and its timing are left alone here, --force or not.
const timingFile = path.join(content, book.page.timing);
const realNarration = existsSync(timingFile) && JSON.parse(readFileSync(timingFile, "utf8")).placeholder !== true;
if (realNarration) {
  console.log(`kept     ${book.page.audio} and ${book.page.timing} (a real reading, not a placeholder)`);
} else {
  write(
    timingFile,
    `${JSON.stringify({ placeholder: true, duration, anchors }, null, 2)}\n`,
    `${words.length} words at ${WORDS_PER_MINUTE} a minute, ${duration} s`,
  );
}

/** A WAV file of silence, `seconds` long. */
function silence(seconds) {
  const samples = Math.round(seconds * SAMPLE_RATE);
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
  return wav;
}
if (!realNarration) write(path.join(content, book.page.audio), silence(duration), `${duration} s of silence`);

// --- Plates ---------------------------------------------------------------
//
// Each placeholder plate is described once, as "what is at this point of the
// picture": a colour and a depth. Drawing the colour image and the depth map
// from the same description keeps them in the same framing, as the real ones
// must be. Depth runs from 0 (nearest) to 1 (farthest).

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (a, b, t) => {
  const c = clamp01((t - a) / (b - a));
  return c * c * (3 - 2 * c);
};

/** Soft, repeatable blotches, so flat colour looks brushed rather than printed. */
function brush(u, v) {
  const wave = (fu, fv, phase) => Math.sin(u * fu + phase) * Math.cos(v * fv - phase * 0.7);
  return 0.5 * wave(23, 17, 1.3) + 0.3 * wave(61, 47, 4.1) + 0.2 * wave(131, 113, 2.2);
}

const HORIZON = 0.56; // v of the horizon, measured from the top

function landscape(u, v) {
  if (v < HORIZON) {
    const t = v / HORIZON;
    return { colour: mix([150, 165, 178], [222, 205, 170], t * t), depth: 1 };
  }
  const t = (v - HORIZON) / (1 - HORIZON);
  return { colour: mix([170, 150, 96], [70, 52, 34], Math.sqrt(t)), depth: 0.82 - 0.66 * t };
}

/** The `test` plate: a landscape with three bold shapes standing at three distances. */
function testScene(u, v) {
  let { colour, depth } = landscape(u, v);

  // Far hills along the horizon.
  const ridge = HORIZON - 0.05 - 0.03 * Math.sin(u * 9) - 0.015 * Math.sin(u * 23 + 1);
  if (v > ridge && v < HORIZON) {
    colour = [96, 112, 128];
    depth = 0.9;
  }

  // A pale tent, mid distance.
  const tent = { x: 0.43, base: 0.74, top: 0.52, half: 0.075 };
  if (v > tent.top && v < tent.base && Math.abs(u - tent.x) < (tent.half * (v - tent.top)) / (tent.base - tent.top)) {
    colour = u < tent.x ? [236, 226, 200] : [200, 186, 158];
    depth = 0.36;
  }

  // A red block, nearer.
  if (u > 0.66 && u < 0.86 && v > 0.5 && v < 0.84) {
    colour = v < 0.56 ? [120, 40, 30] : [168, 58, 40];
    depth = 0.2;
  }

  // A dark tree, nearest: a trunk and a round crown.
  const crown = ((u - 0.2) / 0.13) ** 2 + ((v - 0.4) / 0.2) ** 2;
  if (crown < 1 || (Math.abs(u - 0.2) < 0.018 && v > 0.5 && v < 0.93)) {
    colour = crown < 1 ? mix([30, 62, 40], [52, 92, 52], clamp01(1 - crown)) : [48, 34, 24];
    depth = 0.07;
  }

  return { colour, depth };
}

/** The `test2` plate: squarer, and unlike `test` at a glance. A lake, a tower and a ring of stones. */
function secondTestScene(u, v) {
  let { colour, depth } = landscape(u, v);
  colour = mix(colour, [120, 132, 150], 0.25); // a cooler day than the first test plate

  // A blue lake on the far ground.
  if (((u - 0.3) / 0.2) ** 2 + ((v - 0.66) / 0.05) ** 2 < 1) {
    colour = [70, 110, 160];
    depth = 0.6;
  }
  // A yellow tower, mid distance.
  if (Math.abs(u - 0.68) < 0.05 && v > 0.3 && v < 0.74) {
    colour = v < 0.36 ? [150, 120, 40] : [214, 178, 70];
    depth = 0.34;
  }
  // A dark standing stone, nearest.
  if (((u - 0.44) / 0.06) ** 2 + ((v - 0.84) / 0.11) ** 2 < 1) {
    colour = [58, 54, 60];
    depth = 0.08;
  }
  return { colour, depth };
}

/** A small, repeatable random number from a plate's id, so each stand-in is its own picture. */
function seeded(id) {
  let state = 2166136261;
  for (const char of id) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * The stand-in for a real painting: sky over ground, with a few far ridges
 * and a drift of smoke. The id sets where they fall and how the day is lit,
 * so two stand-ins are not mistaken for one another.
 */
function plainScene(id) {
  const random = seeded(id);
  const warmth = random(); // 0 a grey day, 1 a golden one
  const ridges = [0, 1, 2].map(() => ({ height: 0.03 + 0.05 * random(), waves: 5 + 14 * random(), phase: 6 * random(), tint: random() }));
  const smoke = [0, 1, 2].map(() => ({ u: 0.15 + 0.7 * random(), v: HORIZON + 0.02 + 0.1 * random(), size: 0.07 + 0.08 * random() }));
  return (u, v) => {
    let { colour, depth } = landscape(u, v);
    colour = mix(colour, warmth > 0.5 ? [226, 178, 110] : [128, 142, 160], 0.22 * Math.abs(warmth - 0.5) * 2);
    ridges.forEach((ridge, index) => {
      const top = HORIZON - ridge.height * (0.6 + 0.4 * Math.sin(u * ridge.waves + ridge.phase));
      if (v > top && v < HORIZON) {
        colour = mix([88, 104, 122], [122, 118, 96], ridge.tint);
        depth = 0.94 - 0.03 * index;
      }
    });
    for (const puff of smoke) {
      const d = ((u - puff.u) / puff.size) ** 2 + ((v - puff.v) / (puff.size * 0.45)) ** 2;
      if (d < 1) colour = mix(colour, [226, 222, 212], 0.55 * (1 - d));
    }
    return { colour, depth };
  };
}

function paint(scene) {
  return (u, v) => {
    const { colour } = scene(u, v);
    const shade = 1 + 0.07 * brush(u, v) - 0.3 * ((u - 0.5) ** 2 + (v - 0.5) ** 2);
    return colour.map((c) => Math.max(0, Math.min(255, Math.round(c * shade))));
  };
}

function makePlate(id, scene, meta) {
  const dir = path.join(content, "plates", id);
  mkdirSync(dir, { recursive: true });

  const metaFile = path.join(dir, "meta.json");
  if (meta && (!existsSync(metaFile) || force)) {
    writeFileSync(metaFile, `${JSON.stringify(meta, null, 2)}\n`);
    console.log(`wrote    ${path.relative(root, metaFile)}`);
  }
  // The files are written under the names meta.json gives them, which are the names the build asks for.
  const written = JSON.parse(readFileSync(metaFile, "utf8"));
  const { widthCm, heightCm } = written;
  if (typeof written.image !== "string" || !/\.jpe?g$/i.test(written.image)) {
    console.error(`skipped  plates/${id}: a stand-in picture is a JPEG, so "image" in its meta.json must end in .jpg`);
    process.exitCode = 1;
    return;
  }
  if (written.depth?.file) makeDepth(path.join(dir, written.depth.file), scene, widthCm, heightCm, written.depth.whiteIsFar !== false);
  makePicture(path.join(dir, written.image), scene, widthCm, heightCm);
}

function makeDepth(depthFile, scene, widthCm, heightCm, whiteIsFar) {
  const depthWidth = 960;
  const depthHeight = Math.round((depthWidth * heightCm) / widthCm);
  const depth = new Uint16Array(depthWidth * depthHeight);
  for (let y = 0; y < depthHeight; y++) {
    for (let x = 0; x < depthWidth; x++) {
      const far = clamp01(scene(x / (depthWidth - 1), y / (depthHeight - 1)).depth);
      depth[y * depthWidth + x] = Math.round((whiteIsFar ? far : 1 - far) * 65535);
    }
  }
  write(depthFile, encodeGrey16Png(depthWidth, depthHeight, depth), `${depthWidth} x ${depthHeight}, 16-bit, white = ${whiteIsFar ? "far" : "near"}`);
}

function makePicture(imageFile, scene, widthCm, heightCm) {
  if (existsSync(imageFile) && !force) {
    console.log(`kept     ${path.relative(root, imageFile)} (already there)`);
    return;
  }
  const width = 1920;
  const height = Math.round((width * heightCm) / widthCm);
  const scratch = mkdtempSync(path.join(tmpdir(), "plate-"));
  try {
    const source = path.join(scratch, "plate.png");
    writeFileSync(source, encodeRgbPng(width, height, paint(scene)));
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "88", source, "--out", imageFile], { stdio: "ignore" });
    console.log(`wrote    ${path.relative(root, imageFile)} (${width} x ${height})`);
  } catch (err) {
    console.error(`could not write ${path.relative(root, imageFile)}: this step needs macOS sips. ${err.message}`);
    process.exitCode = 1;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const depthEntry = { file: "depth.png", bits: 16, whiteIsFar: true };

// Three notes for the test plate, one on each shape. u and v are image
// coordinates: u from the left edge, v from the top. The texts are stand-ins.
const TEST_NOTES = [
  {
    id: "tree",
    u: 0.2,
    v: 0.4,
    text: "The tree is the nearest thing in this picture. A real note would say what the painter put here, in twenty-five words or fewer.",
    source: "Placeholder written for the test plate.",
  },
  {
    id: "tent",
    u: 0.43,
    v: 0.64,
    text: "This tent stands in the middle distance. Pinch anywhere to close a note, or wait eight seconds.",
    source: "Placeholder written for the test plate.",
  },
  {
    id: "block",
    u: 0.76,
    v: 0.67,
    text: "A red block, nearer than the tent. Only one note is open at a time.",
    source: "Placeholder written for the test plate.",
  },
];
mkdirSync(path.join(content, "plates", "test"), { recursive: true });
write(path.join(content, "plates", "test", "notes.json"), `${JSON.stringify(TEST_NOTES, null, 2)}\n`, "three placeholder notes");

// Two notes for the second test plate.
const TEST2_NOTES = [
  {
    id: "tower",
    u: 0.68,
    v: 0.5,
    text: "A yellow tower. This note belongs to the second test plate and must never show in the first.",
    source: "Placeholder written for the second test plate.",
  },
  {
    id: "lake",
    u: 0.3,
    v: 0.66,
    text: "A lake on the far ground.",
    source: "Placeholder written for the second test plate.",
  },
];
mkdirSync(path.join(content, "plates", "test2"), { recursive: true });
write(path.join(content, "plates", "test2", "notes.json"), `${JSON.stringify(TEST2_NOTES, null, 2)}\n`, "two placeholder notes");
write(path.join(content, "plates", "test2", "voice.wav"), silence(2), "2 s of silence");

makePlate("test2", secondTestScene, {
  id: "test2",
  title: "Second test plate",
  artist: "Stand-in",
  year: 2026,
  image: "plate.jpg",
  // Squarer than the first: the proportions of the second painting.
  widthCm: 264,
  heightCm: 210,
  scene: "relief",
  depth: depthEntry,
  notes: "notes.json",
  links: [{ to: "test", label: "Back to the first test plate." }],
  // A squarer canvas wraps less far, or it would tower over the reader.
  coverageDeg: 78,
  narration: "voice.wav",
  placeholder: true,
});

makePlate("test", testScene, {
  id: "test",
  title: "Test plate",
  artist: "Placeholder",
  year: 2026,
  image: "plate.jpg",
  widthCm: 355,
  heightCm: 200,
  scene: "relief",
  depth: depthEntry,
  notes: "notes.json",
  links: [{ to: "test2", label: "The same field, on a squarer canvas." }],
  placeholder: true,
});

// Every other plate keeps its hand-written meta.json. Where that says the
// picture is a placeholder, its image and depth are stand-ins drawn here.
for (const id of readdirSync(path.join(content, "plates")).sort()) {
  if (id === "test" || id === "test2") continue;
  const metaFile = path.join(content, "plates", id, "meta.json");
  if (!existsSync(metaFile)) continue;
  if (JSON.parse(readFileSync(metaFile, "utf8")).placeholder === true) makePlate(id, plainScene(id), null);
}
