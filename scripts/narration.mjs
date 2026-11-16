// The narration: a stock voice reading the passages that are in content.
//
//   npm run narration                      make every clip in public/content/audio/narration.json
//   npm run narration -- --voice Bill      the same in another voice, which becomes the default
//   npm run narration -- --model <id>      the same with another model, which becomes the default
//   npm run narration -- --auditions       the first sentence in every voice listed, to choose from
//   npm run narration -- --estimate        say what it would cost, and spend nothing
//   npm run narration -- --again           ask for a fresh reading; the earlier one is kept beside it
//   npm run narration -- --which           list, as JSON, the kept reading each voice would use now; spends nothing
//
// The text is never rewritten: it is read from book.json. Each clip comes back
// with the time of every character, which becomes the page's timing file.
// Generations are kept in auditions/ and reused, so a rerun costs nothing
// unless the text, voice, model or settings changed.

import { writeRecord } from "./lib/audio/record.mjs";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { applyGain, limit, peakDb } from "./lib/audio/dsp.mjs";
import { speak, signedIn, subscription } from "./lib/audio/eleven.mjs";
import { decode, encodeMp3, encodeWavFile, measure } from "./lib/audio/media.mjs";
import { properNouns } from "./lib/audio/names.mjs";
import { CREDITS, auditions, content, hash8, manifestFile, mayISpend, readJson, readManifest, record, shipped, spent, writeJson } from "./lib/audio/project.mjs";
import { latestTake, nextTake, takeName } from "./lib/audio/takes.mjs";
import { spokenText, timingFromAlignment } from "./lib/audio/timing.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);

const configFile = path.join(content, "audio", "narration.json");
const config = readJson(configFile);
if (option("voice")) config.voice = option("voice");
if (option("model")) config.model = option("model");
if (!Object.hasOwn(config.voices, config.voice)) {
  console.error(`No voice called "${config.voice}" in narration.json. Listed: ${Object.keys(config.voices).join(", ")}.`);
  process.exit(1);
}
const book = readJson(path.join(content, "book.json"));
const RATE = 44100;

/** One set of settings for every clip. A voice that reads fast by nature may be given its own speed in "speeds". */
const settingsFor = (voice) => ({ ...config.settings, ...(config.speeds?.[voice] ? { speed: config.speeds[voice] } : {}) });

/** How a reading moves: its pace, its longest pause, and how even the pace is from word to word. */
function delivery(spoken, alignment) {
  const starts = spoken.wordStarts.map((at) => alignment.character_start_times_seconds[at]);
  const ends = alignment.character_end_times_seconds;
  const total = ends[ends.length - 1] - starts[0];
  let longestPause = 0;
  const perLetter = [];
  spoken.wordStarts.forEach((at, i) => {
    const lastLetter = at + [...spoken.text.slice(at).match(/^\S+/)[0]].length - 1;
    const wordEnd = ends[lastLetter];
    if (i + 1 < starts.length) longestPause = Math.max(longestPause, starts[i + 1] - wordEnd);
    perLetter.push((wordEnd - starts[i]) / Math.max(1, lastLetter - at + 1));
  });
  const mean = perLetter.reduce((a, b) => a + b, 0) / perLetter.length;
  const spread = Math.sqrt(perLetter.reduce((a, b) => a + (b - mean) ** 2, 0) / perLetter.length) / mean;
  return { wordsAMinute: Math.round((spoken.words.length / total) * 60), longestPause: Math.round(longestPause * 100) / 100, unevenness: Math.round(spread * 100) / 100 };
}

/** The paragraphs a clip reads. */
function paragraphsOf(clip) {
  if (clip.from === "book.page") return book.page.paragraphs;
  if (Array.isArray(clip.paragraphs)) return clip.paragraphs;
  throw new Error(`Clip "${clip.id}" names no text: give it "from": "book.page" or its own "paragraphs".`);
}

/** What would be asked for, and what a reading of it is called in auditions/. */
function requestFor(name, voice, model, text, context) {
  // No seed: the service refuses one on this endpoint. A reading is kept and reused instead of being asked for twice.
  const settings = settingsFor(voice);
  const body = { text, model_id: model, voice_settings: settings, ...context };
  const request = { voiceId: config.voices[voice], format: config.sourceFormat, body };
  const dir = path.join(auditions, "narration");
  const base = `${name}__${voice}__${model}__${hash8(request)}`;
  const names = existsSync(dir) ? readdirSync(dir) : [];
  return { settings, request, dir, base, kept: latestTake(names, base), next: nextTake(names, base) };
}

/** What is said before and after a clip, so that it continues the one before it. */
function contextOf(index) {
  const context = {};
  if (index > 0) context.previous_text = clips[index - 1].spoken.text;
  if (index < clips.length - 1) context.next_text = clips[index + 1].spoken.text;
  return context;
}

/** Ask for a reading, or take the latest one made before with exactly this request. */
async function reading(name, voice, model, text, context) {
  const { settings, request, dir, base, kept: before, next } = requestFor(name, voice, model, text, context);
  if (before > 0 && !flag("again")) {
    const made = path.join(dir, takeName(base, before));
    return { stem: made, ...readJson(`${made}.json`), fresh: false };
  }
  // A fresh reading goes beside the earlier ones, never over them: each was paid for.
  const stem = path.join(dir, takeName(base, next));
  const credits = [...text].length * CREDITS.perCharacter;
  mayISpend(credits, `reading "${name}" in ${voice}`);
  const answer = await speak(request);
  mkdirSync(path.dirname(stem), { recursive: true });
  writeFileSync(`${stem}.mp3`, answer.audio);
  const kept = { voice, model, text, context, settings, alignment: answer.alignment, normalized: answer.normalized };
  writeJson(`${stem}.json`, kept);
  record({ kind: "speech", what: name, voice, model, characters: [...text].length, credits, file: path.relative(auditions, `${stem}.mp3`) });
  return { stem, ...kept, fresh: true };
}

const clips = config.clips.map((clip) => ({ ...clip, spoken: spokenText(paragraphsOf(clip), config.pronunciation) }));
const firstSentence = (clips[0].spoken.text.match(/^[^.!?]*[.!?]/) ?? [clips[0].spoken.text])[0];

if (flag("which")) {
  // For the audition page: the kept reading each listed voice would use with the settings as they are now.
  const current = {};
  for (const voice of Object.keys(config.voices)) {
    current[voice] = clips.map((clip, index) => {
      const { base, kept } = requestFor(clip.id, voice, config.model, clip.spoken.text, contextOf(index));
      return kept > 0 ? `${takeName(base, kept)}.mp3` : null;
    });
  }
  console.log(JSON.stringify(current));
  process.exit(0);
}

if (flag("estimate")) {
  const voices = Object.keys(config.voices).length;
  const all = clips.reduce((total, clip) => total + [...clip.spoken.text].length, 0);
  console.log(`Every clip once: ${all} credits (${clips.map((c) => `${c.id} ${[...c.spoken.text].length}`).join(", ")}).`);
  console.log(`The first sentence in ${voices} voices: ${voices * [...firstSentence].length} credits.`);
  console.log(`Spent so far by these scripts: ${spent()} credits.`);
  process.exit(0);
}

if (!(await signedIn())) {
  console.error("The ElevenLabs CLI is not signed in. Run: elevenlabs auth login");
  process.exit(1);
}
const account = await subscription();
if (account.tier === "free") {
  console.error("This account is on the free tier, whose audio may not be used in this project. Nothing was generated.");
  process.exit(1);
}

if (flag("auditions")) {
  // The first sentence in every voice listed, with the rest of the passage as what comes next.
  const rest = clips[0].spoken.text.slice(firstSentence.length).trim();
  const models = (option("models") ?? config.model).split(",");
  for (const model of models) {
    for (const voice of Object.keys(config.voices)) {
      const made = await reading("first-sentence", voice, model, firstSentence, { next_text: rest });
      const ends = made.alignment.character_end_times_seconds;
      const seconds = ends[ends.length - 1];
      const out = path.join(auditions, "voices", `first-sentence__${voice}__${model}.mp3`);
      mkdirSync(path.dirname(out), { recursive: true });
      writeFileSync(out, readFileSync(`${made.stem}.mp3`));
      const words = firstSentence.split(/\s+/).length;
      console.log(`${voice.padEnd(8)} ${model.padEnd(24)} ${seconds.toFixed(2)} s, ${((words / seconds) * 60).toFixed(0)} words a minute${made.fresh ? "" : " (made before)"}`);
    }
  }
  console.log(`\nListen: auditions/voices/, or the audition page. Spent so far: ${spent()} credits.`);
  process.exit(0);
}

const manifest = readManifest();
const made = [];
for (const [index, clip] of clips.entries()) {
  const got = await reading(clip.id, config.voice, config.model, clip.spoken.text, contextOf(index));

  // Level only: gain, and the peaks held down. Nothing is trimmed or moved, so the times stay true.
  const raw = await decode(`${got.stem}.mp3`, RATE);
  const probe = path.join(auditions, "narration", `${clip.id}__probe.wav`);
  const out = path.join(content, clip.audio);
  // The encoder can lift a peak a little, so the samples are held a decibel under the limit asked for.
  const ceiling = config.level.peakDb - 1;
  let gain = 0;
  let after;
  for (let pass = 0; pass < 4; pass++) {
    const levelled = limit(applyGain(raw, gain), RATE, ceiling);
    await encodeWavFile(levelled, RATE, probe);
    const now = await measure(probe);
    if (pass > 0 && Math.abs(now.lufs - config.level.lufs) < 0.15) {
      await encodeMp3(levelled, RATE, out, config.bitrate);
      after = await measure(out);
      break;
    }
    gain += config.level.lufs - now.lufs;
    if (pass === 3) {
      await encodeMp3(limit(applyGain(raw, gain), RATE, ceiling), RATE, out, config.bitrate);
      after = await measure(out);
    }
  }
  if (after.peakDb > config.level.peakDb) throw new Error(`${clip.audio} peaks at ${after.peakDb} dB, over the limit of ${config.level.peakDb} dB.`);
  const heldDb = peakDb(applyGain(raw, gain)) - ceiling;

  const timing = timingFromAlignment(clip.spoken, got.alignment, raw.length / RATE);
  writeJson(path.join(content, clip.timing), timing);
  const how = delivery(clip.spoken, got.alignment);
  made.push({ id: clip.id, ...shipped(clip.audio, after), timing: clip.timing, words: clip.spoken.words.length, characters: [...clip.spoken.text].length, gainDb: Math.round(gain * 10) / 10, ...how, source: path.relative(auditions, `${got.stem}.mp3`) });
  console.log(`  pace ${how.wordsAMinute} words a minute, longest pause ${how.longestPause} s, unevenness ${how.unevenness} (lower is more even)`);
  console.log(`${clip.id}: ${after.seconds.toFixed(2)} s, ${after.lufs} LUFS, peak ${after.peakDb} dB, ${(made.at(-1).bytes / 1024).toFixed(0)} kB -> ${clip.audio} and ${clip.timing} (${timing.anchors.length} words)${got.fresh ? "" : " (reading made before)"}`);
  if (heldDb > 0) console.log(`  the loudest peaks were held down by up to ${heldDb.toFixed(1)} dB to reach that level under the peak limit`);
}

// The page plays the clip that book.json names.
const page = clips.find((clip) => clip.from === "book.page");
if (page && book.page.audio !== page.audio) {
  book.page.audio = page.audio;
  writeJson(path.join(content, "book.json"), book);
  console.log(`book.json now names ${page.audio}.`);
}

manifest.narration = { voice: config.voice, voiceId: config.voices[config.voice], model: config.model, settings: settingsFor(config.voice), generated: new Date().toISOString().slice(0, 10), tier: account.tier, clips: made };
writeJson(manifestFile, manifest);
if (option("voice") || option("model")) writeJson(configFile, config);

const names = properNouns(clips.flatMap((clip) => paragraphsOf(clip)));
console.log(`\nNames to check by ear: ${names.length ? names.map((n) => `${n.name} (${n.count})`).join(", ") : "none"}.`);
if (Object.keys(config.pronunciation).length) console.log(`Respelled for the voice: ${JSON.stringify(config.pronunciation)}`);
console.log(`Record: ${await writeRecord()}`);
console.log(`Voice ${config.voice}, model ${config.model}. Spent so far by these scripts: ${spent()} credits.`);
