// The written record of what was generated: docs/licences/elevenlabs.md.
// Both audio scripts rewrite it from the manifest when they finish, so it
// always describes the files that are in the build. It never holds a key.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cliVersion, signedIn, subscription } from "./eleven.mjs";
import { manifestFile, readManifest, root, writeJson } from "./project.mjs";

const file = path.join(root, "docs", "licences", "elevenlabs.md");
const cell = (value) => String(value ?? "").replace(/\|/g, "\\|");

export async function writeRecord() {
  const manifest = readManifest();
  // The tier and the tool, as the CLI reports them now. Without a sign-in the last recorded ones stand.
  try {
    manifest.cli = await cliVersion();
    if (await signedIn()) manifest.tier = (await subscription()).tier;
  } catch {
    // Keep what was recorded before.
  }
  writeJson(manifestFile, manifest);

  const n = manifest.narration;
  const sounds = manifest.sounds ?? [];
  const bytes = [...(n?.clips ?? []), ...sounds].reduce((sum, entry) => sum + entry.bytes, 0);
  const lines = [
    "# ElevenLabs: the generated audio",
    "",
    "The narration and every sound effect in this build were generated with ElevenLabs. This file is the record of that. It is written by `npm run narration` and `npm run sfx` from `public/content/audio/audio.json`, so it describes the files as they are now; do not edit it by hand.",
    "",
    "| | |",
    "| --- | --- |",
    `| Narration generated | ${n?.generated ?? "not yet"} |`,
    `| Sound effects generated | ${manifest.soundsGenerated ?? "not yet"} |`,
    `| Tool | \`@elevenlabs/cli\` (\`${manifest.cli ?? "version not recorded"}\`): \`text-to-speech convert_with_timestamps\` and \`text-to-sound-effects convert\` |`,
    `| Account tier, as the CLI reports it | \`${manifest.tier ?? n?.tier ?? "not recorded"}\` |`,
    `| Audio that ships | ${(bytes / 1024 / 1024).toFixed(2)} MB in ${(n?.clips ?? []).length + sounds.length} files |`,
    "",
    "**Terms.** ElevenLabs Terms of Service (non-EEA), last updated 9 October 2026, https://elevenlabs.io/terms-of-use, as read on 2026-11-16. Section 1(c)(ii): on a paid plan \"you may use the Services for commercial purposes\"; on the free plan, section 1(c)(i), only for non-commercial ones, which is why the scripts refuse to run on a free account. Section 4(c)(ii): \"you retain all rights in and to your Output.\" Check the terms again if the plan changes.",
    "",
    "**No key is kept here.** The CLI holds its own sign-in in the system keychain. The scripts call the CLI and never read, print or store a credential. No file in this repository contains one.",
    "",
    "**Nothing is generated while the book is read.** These are files in the build. The service was used while the build was made, and only then.",
    "",
    "## Narration",
    "",
  ];
  if (n) {
    lines.push(
      `A synthetic voice: the stock voice **${n.voice}** (voice id \`${n.voiceId}\`, category \`premade\`; not a cloned voice and not a person's). Model \`${n.model}\`. Settings: ${Object.entries(n.settings ?? {}).map(([k, v]) => `${k} ${v}`).join(", ")}. The text is the page's own, from \`book.json\`, unchanged.`,
      "",
      "| Clip | File | Length | Loudness | Peak | Pace | Timing |",
      "| --- | --- | --- | --- | --- | --- | --- |",
      ...n.clips.map((c) => `| ${cell(c.id)} | \`${cell(c.file)}\` | ${c.seconds} s | ${c.lufs} LUFS | ${c.peakDb} dB | ${c.wordsAMinute ?? "?"} words a minute | \`${cell(c.timing)}\`, one anchor for each of ${c.words} words |`),
      "",
    );
  } else {
    lines.push("None generated yet.", "");
  }
  lines.push(
    "## Sound effects",
    "",
    "Generated from the written descriptions in `public/content/audio/sfx.json`. Each was then trimmed, faded and brought to its group's level. \"Level\" is loudness (LUFS) for the longer sounds, and the level of the sounding part for the short ones, which are too short for a loudness reading.",
    "",
    "| Id | File | Length | Level | Peak | Model | Take | Chosen | Description given |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...sounds.map((s) => `| ${cell(s.id)} | \`${cell(s.file)}\` | ${s.seconds} s | ${s.level} dB (${s.levelBy}) | ${s.peakDb} dB | \`${cell(s.model)}\` | \`${cell(path.basename(s.source))}\` | ${cell(s.chosen)} | ${cell(s.prompt)} |`),
    "",
    "Every take that was generated, including those not used, is kept in `auditions/`, which is not committed. `auditions/ledger.json` lists each request.",
    "",
  );
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, lines.join("\n"));
  return path.relative(root, file);
}
