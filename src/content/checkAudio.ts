import type { ContentSource } from "./check.js";
import { loopSeam, parseWav, peakDb } from "./wav.js";

/**
 * The rules the generated audio must keep. Run as part of the content check.
 *
 * Two files in content/audio say what is wanted: narration.json and sfx.json
 * (the prompts, lengths and levels). A third, audio.json, is written by
 * `npm run narration` and `npm run sfx` and says what was made: for each file
 * its size, its hash, its length and its measured level.
 *
 * A compressed file cannot be measured here without a decoder, so its level
 * and length are taken from audio.json, and the file's hash must match the
 * one recorded there: the measurements are then known to be of these bytes.
 * The loop is plain samples, and is measured here directly.
 */

/** How far a clip's level may be from its group's, dB. */
const LEVEL_TOLERANCE = 4;
/** A compressed file's peak may come out a little over the peak its samples were held to, dB. */
const PEAK_ALLOWANCE = 0.6;
/** All the audio that ships, bytes: "under about 3 MB". */
export const AUDIO_BUDGET = 3.2 * 1024 * 1024;

interface Shipped {
  id: string;
  file: string;
  bytes: number;
  sha256: string;
  seconds: number;
  lufs: number | null;
  peakDb: number | null;
  level?: number;
}

type Json = Record<string, unknown>;

export function checkAudio(source: ContentSource, tunables: Record<string, unknown> = {}, pageWords: number | null = null, pageAudio: string | null = null): string[] {
  const problems: string[] = [];
  const json = (file: string): Json | null => {
    const bytes = source.read(file);
    if (!bytes) return null;
    try {
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Json;
    } catch {
      // Reported just below.
    }
    problems.push(`${file}: is not a JSON object.`);
    return null;
  };

  const sfx = json("audio/sfx.json");
  const narration = json("audio/narration.json");
  if (!sfx && !narration) return problems; // No audio pass in this content: nothing to hold it to.
  const manifest = json("audio/audio.json");
  if (!manifest) {
    problems.push("audio/audio.json: is missing. Run `npm run narration` and `npm run sfx` to make the audio and this record of it.");
    return problems;
  }

  let total = 0;
  /** The checks every shipped file gets. Returns its bytes if it is there and is the file that was measured. */
  const present = (entry: Shipped): Uint8Array | null => {
    const bytes = source.read(entry.file);
    if (!bytes) {
      problems.push(`${entry.file}: is missing, though audio/audio.json lists it.`);
      return null;
    }
    total += bytes.length;
    const digest = source.digest?.(entry.file);
    if (bytes.length !== entry.bytes || (digest && digest !== entry.sha256)) {
      problems.push(`${entry.file}: is not the file that was measured (its size or hash differs from audio/audio.json). Run the script that makes it again.`);
      return null;
    }
    return bytes;
  };

  // --- Sound effects ---------------------------------------------------------
  if (sfx) {
    const groups = (sfx.groups ?? {}) as Record<string, { level?: number; peakDb?: number }>;
    const made = new Map(((manifest.sounds as Shipped[] | undefined) ?? []).map((entry) => [entry.id, entry]));
    for (const sound of (sfx.sounds as Json[] | undefined) ?? []) {
      const id = String(sound.id);
      const entry = made.get(id);
      if (!entry) {
        problems.push(`audio/sfx.json: "${id}" has no generated file. Run \`npm run sfx\`.`);
        continue;
      }
      const bytes = present(entry);
      const group = groups[String(sound.group)];
      if (!group || typeof group.level !== "number" || typeof group.peakDb !== "number") {
        problems.push(`audio/sfx.json: "${id}" is in group "${sound.group}", which has no level and peak.`);
        continue;
      }

      // Length: what the movement it goes with lasts, from the tunables where it names one.
      const wanted = typeof sound.secondsFrom === "string" ? tunables[sound.secondsFrom] : sound.seconds;
      if (typeof wanted !== "number") {
        problems.push(`audio/sfx.json: "${id}" has no length: ${typeof sound.secondsFrom === "string" ? `there is no tunable "${sound.secondsFrom}"` : 'give it "seconds"'}.`);
      } else {
        // Never longer: a sound must not outlast its movement. A little shorter is silence trimmed from its start,
        // or, for a loop, the second and a half that mending its join takes.
        const least = sound.loop ? wanted - 2 : wanted * 0.8 - 0.1;
        if (entry.seconds > wanted + 0.06 || entry.seconds < least) {
          problems.push(`${entry.file}: lasts ${entry.seconds} s, but "${id}" should last ${wanted} s${typeof sound.secondsFrom === "string" ? ` (${sound.secondsFrom})` : ""}. Run \`npm run sfx\`.`);
        }
      }

      // Level: each group has one, so sounds of a kind are as loud as one another.
      if (typeof entry.level !== "number" || Math.abs(entry.level - group.level) > LEVEL_TOLERANCE) {
        problems.push(`${entry.file}: its level is ${entry.level} dB; group "${sound.group}" is set at ${group.level} dB, give or take ${LEVEL_TOLERANCE}.`);
      }
      if (typeof entry.peakDb !== "number" || entry.peakDb > group.peakDb + PEAK_ALLOWANCE) {
        problems.push(`${entry.file}: peaks at ${entry.peakDb} dB, over the ${group.peakDb} dB its group allows.`);
      }

      if (sound.loop) {
        if (!entry.file.endsWith(".wav")) {
          problems.push(`${entry.file}: a loop must be a WAV file. MP3 and the like pad both ends, which is heard as a gap every time round.`);
        } else if (bytes) {
          try {
            const wav = parseWav(bytes);
            const seam = loopSeam(wav.samples, wav.sampleRate);
            if (!seam.clean) problems.push(`${entry.file}: does not loop cleanly. ${seam.reason}`);
            if (Math.abs(wav.seconds - entry.seconds) > 0.01) problems.push(`${entry.file}: lasts ${wav.seconds.toFixed(3)} s, not the ${entry.seconds} s recorded for it.`);
            if (peakDb(wav.samples) > group.peakDb + 0.1) problems.push(`${entry.file}: peaks at ${peakDb(wav.samples).toFixed(1)} dB, over the ${group.peakDb} dB its group allows.`);
          } catch (err) {
            problems.push(`${entry.file}: ${(err as Error).message}`);
          }
        }
      }
    }
  }

  // --- Narration ---------------------------------------------------------------
  if (narration) {
    const told = manifest.narration as { tier?: string; voice?: string; clips?: (Shipped & { timing?: string; words?: number })[] } | null | undefined;
    const level = (narration.level ?? {}) as { lufs?: number; peakDb?: number };
    const clips = (narration.clips as Json[] | undefined) ?? [];
    if (!told || !Array.isArray(told.clips)) {
      problems.push("audio/narration.json: no narration has been generated. Run `npm run narration`.");
    } else {
      if (told.tier === "free") problems.push("audio/audio.json: the narration was made on a free account, whose audio may not be used here.");
      for (const clip of clips) {
        const entry = told.clips.find((made) => made.id === clip.id);
        if (!entry) {
          problems.push(`audio/narration.json: clip "${clip.id}" has no generated file. Run \`npm run narration\`.`);
          continue;
        }
        present(entry);
        if (entry.file !== clip.audio) problems.push(`audio/audio.json: clip "${clip.id}" was written to ${entry.file}, but narration.json names ${clip.audio}.`);
        if (typeof level.lufs === "number" && (typeof entry.lufs !== "number" || Math.abs(entry.lufs - level.lufs) > 1.5)) {
          problems.push(`${entry.file}: is at ${entry.lufs} LUFS; the narration is set at ${level.lufs} LUFS, give or take 1.5.`);
        }
        if (typeof level.peakDb === "number" && (typeof entry.peakDb !== "number" || entry.peakDb > level.peakDb)) {
          problems.push(`${entry.file}: peaks at ${entry.peakDb} dB, over the ${level.peakDb} dB the narration allows.`);
        }

        // The timing file is the reading's own: one anchor for each displayed word, and as long as the clip.
        const timing = typeof clip.timing === "string" ? json(clip.timing) : null;
        if (typeof clip.timing === "string" && !timing) problems.push(`${clip.timing}: is missing, though narration.json names it for clip "${clip.id}".`);
        if (timing) {
          if (timing.placeholder === true) problems.push(`${clip.timing}: is still the placeholder timing, not the timing of ${entry.file}.`);
          if (typeof timing.duration !== "number" || Math.abs(timing.duration - entry.seconds) > 0.25) {
            problems.push(`${clip.timing}: says the clip lasts ${timing.duration} s, but ${entry.file} lasts ${entry.seconds} s.`);
          }
          const anchors = Array.isArray(timing.anchors) ? timing.anchors.length : 0;
          const words = clip.from === "book.page" ? pageWords : (entry.words ?? null);
          if (words !== null && anchors !== words) {
            problems.push(`${clip.timing}: has ${anchors} anchors for a text of ${words} words. A generated reading has one for each word; run \`npm run narration\`.`);
          }
        }
        if (clip.from === "book.page" && pageAudio !== null && pageAudio !== entry.file) {
          problems.push(`book.json: page.audio names ${pageAudio}, but the narration generated for the page is ${entry.file}.`);
        }
      }
    }
  }

  if (total > AUDIO_BUDGET) {
    problems.push(`The audio that ships comes to ${(total / 1024 / 1024).toFixed(2)} MB; the budget is about 3 MB.`);
  }
  return problems;
}
