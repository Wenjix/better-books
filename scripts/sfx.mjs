// The sound effects: generated from the prompts in public/content/audio/sfx.json.
//
//   npm run sfx                       generate what is missing, then make the shipped files
//   npm run sfx -- --estimate         say what it would cost, and spend nothing
//   npm run sfx -- --only pinch,page_turn
//   npm run sfx -- --more 2           two more variations of each (or of --only)
//   npm run sfx -- --model eleven_text_to_sound_v3   variations from another model, kept beside the others
//   npm run sfx -- --no-generate      only remake the shipped files from what is in auditions/
//   npm run sfx -- --which            list, as JSON, the takes that count for each sound now; spends nothing
//
// Every variation is kept in auditions/sfx/<id>/ and never asked for twice.
// A take counts for a sound only if it was made for what sfx.json asks now:
// change a description or a length, and the next run makes new takes.
// The keeper for each id is the one named under "keep" in sfx.json (the
// audition page writes it there); until one is named, the script picks by
// measurement and says so. Lengths come from the tunables, so a clip lasts
// as long as the movement it goes with.

import { writeRecord } from "./lib/audio/record.mjs";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { activeDb, crossfadeLoop, fade, fitLength, level, peakDb, trimLeadingSilence } from "./lib/audio/dsp.mjs";
import { signedIn, soundEffect, subscription } from "./lib/audio/eleven.mjs";
import { decode, encodeMp3, encodeWavFile, measure, resample } from "./lib/audio/media.mjs";
import { CREDITS, auditions, content, manifestFile, mayISpend, readJson, readManifest, record, shipped, spent, writeJson } from "./lib/audio/project.mjs";
import { nextIndex, sameRequest } from "./lib/audio/takes.mjs";
import { withTs } from "./lib/load-ts.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);

const configFile = path.join(content, "audio", "sfx.json");
const config = readJson(configFile);
const model = option("model") ?? config.model;
const tag = model.replace("eleven_text_to_sound_", "");
const only = option("only")?.split(",");
const more = Number(option("more") ?? 0);

const { tunables, loopSeam } = await withTs(async (load) => ({
  tunables: { ...(await load("/src/tunables.ts")).TUNABLES },
  loopSeam: (await load("/src/content/wav.ts")).loopSeam,
}));

const sounds = config.sounds
  .filter((sound) => !only || only.includes(sound.id))
  .map((sound) => ({ ...sound, seconds: sound.secondsFrom ? tunables[sound.secondsFrom] : sound.seconds }));
for (const sound of sounds) {
  if (!(sound.seconds >= 0.5 && sound.seconds <= 30)) throw new Error(`"${sound.id}" asks for ${sound.seconds} s; the service makes 0.5 to 30 s.`);
}

const folder = (id) => path.join(auditions, "sfx", id);
const everyTake = (id) => (existsSync(folder(id)) ? readdirSync(folder(id)).filter((name) => /\.(mp3|wav)$/.test(name)).sort() : []);
const recordOf = (id, name) => {
  const file = path.join(folder(id), name.replace(/\.(mp3|wav)$/, ".json"));
  return existsSync(file) ? readJson(file) : null;
};
/** What a sound asks for now. A take made for anything else is kept to listen to, but is not this sound's. */
const wantedOf = (sound) => ({ prompt: sound.prompt, seconds: sound.seconds, loop: Boolean(sound.loop), promptInfluence: config.promptInfluence });
const takes = (sound) => everyTake(sound.id).filter((name) => sameRequest(recordOf(sound.id, name), wantedOf(sound)));
const takesOf = (sound, modelTag) => takes(sound).filter((name) => name.includes(`__${modelTag}__`));

if (flag("which")) {
  // For the audition page: only these may be marked as keepers. The rest were made for another description or length.
  console.log(JSON.stringify(Object.fromEntries(sounds.map((sound) => [sound.id, takes(sound)]))));
  process.exit(0);
}

// --- What to ask for ---------------------------------------------------------
const wanted = [];
for (const sound of sounds) {
  const have = takesOf(sound, tag).length;
  const want = Math.max(config.variations, have) + more;
  // Numbered after every take there is, stale ones included, so nothing is written over.
  const first = nextIndex(everyTake(sound.id), sound.id, tag);
  for (let k = 0; k < want - have; k++) wanted.push({ sound, n: first + k, credits: Math.ceil(sound.seconds * CREDITS.perSecondOfSound) });
}
const cost = wanted.reduce((total, w) => total + w.credits, 0);
if (flag("estimate") || wanted.length > 0) {
  console.log(`${wanted.length} new generation${wanted.length === 1 ? "" : "s"} with ${model}: about ${cost} credits. Spent so far by these scripts: ${spent()}.`);
}
if (flag("estimate")) process.exit(0);

// --- Ask -----------------------------------------------------------------------
if (wanted.length > 0 && !flag("no-generate")) {
  if (!(await signedIn())) {
    console.error("The ElevenLabs CLI is not signed in. Run: elevenlabs auth login");
    process.exit(1);
  }
  if ((await subscription()).tier === "free") {
    console.error("This account is on the free tier, whose audio may not be used in this project. Nothing was generated.");
    process.exit(1);
  }
  for (const { sound, n, credits } of wanted) {
    mayISpend(credits, `"${sound.id}" variation ${n}`);
    mkdirSync(folder(sound.id), { recursive: true });
    const body = { text: sound.prompt, duration_seconds: sound.seconds, prompt_influence: config.promptInfluence, model_id: model, ...(sound.loop ? { loop: true } : {}) };
    // A loop is asked for as plain samples: MP3 pads both ends, and the padding would be the gap.
    const formats = sound.loop ? config.loopSourceFormats : [config.sourceFormat];
    let file = null;
    let refused = null;
    for (const format of formats) {
      const candidate = path.join(folder(sound.id), `${sound.id}__${tag}__v${n}.${format.startsWith("wav") ? "wav" : "mp3"}`);
      try {
        await soundEffect({ format, body, file: candidate });
        if (existsSync(candidate) && statSync(candidate).size > 1000) {
          file = candidate;
          writeJson(candidate.replace(/\.(mp3|wav)$/, ".json"), { id: sound.id, model, format, prompt: sound.prompt, seconds: sound.seconds, loop: Boolean(sound.loop), promptInfluence: config.promptInfluence });
          break;
        }
      } catch (err) {
        refused = err;
      }
    }
    if (!file) throw refused ?? new Error(`No audio came back for "${sound.id}".`);
    record({ kind: "sound", what: sound.id, model, seconds: sound.seconds, credits, file: path.relative(auditions, file) });
    console.log(`made ${path.relative(auditions, file)}`);
  }
}

// --- Describe a take, to choose by measurement until someone has listened ---------
function describe(samples, rate) {
  const peak = 10 ** (peakDb(samples) / 20) || 1e-9;
  const block = Math.round(0.05 * rate);
  const levels = [];
  for (let at = 0; at + block <= samples.length; at += block) {
    let sum = 0;
    for (let i = at; i < at + block; i++) sum += samples[i] * samples[i];
    levels.push(10 * Math.log10(sum / block + 1e-12));
  }
  const loud = Math.max(...levels);
  const active = levels.filter((level) => level > loud - 30).length * 0.05;
  // Onsets: blocks that rise sharply above the one before.
  let onsets = 0;
  for (let i = 1; i < levels.length; i++) if (levels[i] > loud - 18 && levels[i] - levels[i - 1] > 9) onsets += 1;
  if (levels[0] > loud - 18) onsets += 1;
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i] >= 0 !== samples[i - 1] >= 0) crossings += 1;
  const mean = levels.reduce((a, b) => a + b, 0) / levels.length;
  const steadiness = Math.sqrt(levels.reduce((a, b) => a + (b - mean) ** 2, 0) / levels.length);
  return { active, onsets, brightness: (crossings / samples.length) * rate * 0.5, steadiness, peak };
}

/** Lower is better. What each group is for decides what counts against a take. */
function penalty(sound, d) {
  if (sound.group === "ambient") return d.steadiness + d.onsets * 2; // a bed should not draw the ear
  if (sound.group === "cannon") return Math.abs(d.onsets - 1) * 10 + d.brightness / 400; // one shot, and muffled
  if (sound.group === "interface") return Math.abs(d.onsets - 1) * 5 + d.active * 4; // one small event, soon over
  return d.onsets * 3 + d.steadiness / 10; // a swell: no sudden events
}

// --- Make the shipped files ------------------------------------------------------
const RATE = 44100;
const manifest = readManifest();
const made = new Map((manifest.sounds ?? []).map((entry) => [entry.id, entry]));
const scratch = path.join(auditions, "sfx", "_probe.wav");

for (const sound of sounds) {
  const all = takes(sound);
  if (all.length === 0) {
    const stale = everyTake(sound.id).length;
    console.log(`${sound.id}: ${stale > 0 ? `the ${stale} takes in auditions/ were made for another description or length; run \`npm run sfx\` to make new ones` : "nothing in auditions/ yet; the synthesised sound stays"}.`);
    continue;
  }
  let chosen = config.keep[sound.id];
  let why = "kept by ear";
  if (chosen && !all.includes(chosen)) console.log(`${sound.id}: the keeper ${chosen} was made for another description or length, so a take is picked by measurement until a new keeper is marked.`);
  if (!chosen || !all.includes(chosen)) {
    // Nobody has chosen: pick by measurement. Cannons take different takes, so four shots are four sounds.
    const taken = new Set([...made.values()].filter((entry) => entry.id !== sound.id && entry.group === sound.group).map((entry) => path.basename(entry.source)));
    const scored = [];
    for (const name of all) {
      const samples = await decode(path.join(folder(sound.id), name), 22050);
      scored.push({ name, score: penalty(sound, describe(samples, 22050)) });
    }
    scored.sort((a, b) => a.score - b.score);
    chosen = (scored.find((take) => !taken.has(take.name)) ?? scored[0]).name;
    why = "picked by measurement; not yet heard";
  }
  const source = path.join(folder(sound.id), chosen);
  const target = config.groups[sound.group];
  let file;
  let extra = {};

  if (sound.loop) {
    // Three copies end to end, resampled, and the middle one kept: the ends of the loop are never an edge.
    const info = await measure(source);
    const native = await decode(source, Math.round((await probeRate(source)) || 48000));
    const nativeRate = Math.round(native.length / info.seconds);
    const tripled = new Float32Array(native.length * 3);
    for (let k = 0; k < 3; k++) tripled.set(native, k * native.length);
    const resampled = await resample(tripled, nativeRate, config.loopSampleRate);
    const length = Math.round((native.length * config.loopSampleRate) / nativeRate);
    let loop = resampled.slice(length, length * 2);
    let seam = loopSeam(loop, config.loopSampleRate);
    let mended = false;
    if (!seam.clean) {
      // The take does not meet itself: fade its end into its start. It comes out a little shorter.
      loop = crossfadeLoop(loop, config.loopSampleRate, 1.5);
      seam = loopSeam(loop, config.loopSampleRate);
      mended = true;
    }
    if (!seam.clean) throw new Error(`${sound.id}: the loop does not meet itself even after mending. ${seam.reason}`);
    loop = level(loop, config.loopSampleRate, { measured: await levelOf(loop, config.loopSampleRate, target), target: target.level, peakDb: target.peakDb, limitDb: target.limitDb });
    seam = loopSeam(loop, config.loopSampleRate);
    if (!seam.clean) throw new Error(`${sound.id}: levelling broke the loop. ${seam.reason}`);
    file = `audio/${sound.id}.wav`;
    await encodeWavFile(loop, config.loopSampleRate, path.join(content, file));
    extra = { loop: true, mended, seam: { jump: +seam.jump.toFixed(5), typicalStep: +seam.typicalStep.toFixed(5), levelDb: +seam.levelDb.toFixed(2) } };
  } else {
    let clip = trimLeadingSilence(await decode(source, RATE), RATE);
    clip = fitLength(clip, RATE, sound.seconds);
    // A short fade in stops a click; the fade out is long enough that a cut tail is not heard as one.
    clip = fade(clip, RATE, 0.004, Math.min(0.5, (clip.length / RATE) * 0.25));
    // Twice: holding the peaks down takes a little level away, and the second pass puts it back.
    for (let pass = 0; pass < 2; pass++) clip = level(clip, RATE, { measured: await levelOf(clip, RATE, target), target: target.level, peakDb: target.peakDb, limitDb: pass === 0 ? target.limitDb : 2 });
    file = `audio/${sound.id}.mp3`;
    await encodeMp3(clip, RATE, path.join(content, file), config.bitrate);
  }

  const after = await measure(path.join(content, file));
  // The level by this group's own measure, taken from the file that ships.
  const shippedSamples = await decode(path.join(content, file), sound.loop ? config.loopSampleRate : RATE);
  after.level = Math.round((await levelOf(shippedSamples, sound.loop ? config.loopSampleRate : RATE, target)) * 10) / 10;
  const entry = { id: sound.id, group: sound.group, ...shipped(file, after), level: after.level, levelBy: target.by, target: sound.seconds, ...extra, model: readJson(source.replace(/\.(mp3|wav)$/, ".json")).model, prompt: sound.prompt, source: path.relative(auditions, source), chosen: why };
  made.set(sound.id, entry);
  console.log(`${sound.id.padEnd(14)} ${after.seconds.toFixed(2).padStart(6)} s  ${String(after.level).padStart(6)} dB (${target.by}, wanted ${target.level})  peak ${String(after.peakDb).padStart(6)} dB  ${(entry.bytes / 1024).toFixed(0).padStart(5)} kB  ${chosen} (${why})${extra.mended ? " [loop mended]" : ""}`);
}

/** A clip's level by its group's measure: loudness for a long clip, the level of its sounding part for a short one. */
async function levelOf(samples, rate, target) {
  if (target.by === "active") return activeDb(samples, rate);
  await encodeWavFile(samples, rate, scratch);
  const { lufs } = await measure(scratch);
  return lufs ?? activeDb(samples, rate);
}

async function probeRate(file) {
  const { execFileSync } = await import("node:child_process");
  return Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=sample_rate", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());
}

// In the order of sfx.json, and only ids that are still in it.
manifest.sounds = config.sounds.map((sound) => made.get(sound.id)).filter(Boolean);
manifest.soundsGenerated = new Date().toISOString().slice(0, 10);
writeJson(manifestFile, manifest);

const total = [...(manifest.narration?.clips ?? []), ...manifest.sounds].reduce((sum, entry) => sum + entry.bytes, 0);
console.log(`Record: ${await writeRecord()}`);
console.log(`\nShipped audio in all: ${(total / 1024 / 1024).toFixed(2)} MB. Spent so far by these scripts: ${spent()} credits.`);
