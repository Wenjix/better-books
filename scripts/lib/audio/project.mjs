// Where the audio scripts keep things, and the two records they share:
// the ledger of credits spent, and the manifest of what ships.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const content = path.join(root, "public", "content");
/** Every generation is kept here, to be listened to and chosen from. Never committed. */
export const auditions = path.join(root, "auditions");
export const manifestFile = path.join(content, "audio", "audio.json");
const ledgerFile = path.join(auditions, "ledger.json");

/** The most credits the scripts may spend in all, as the owner set it. ELEVEN_CREDIT_LIMIT overrides. */
export const CREDIT_LIMIT = Number(process.env.ELEVEN_CREDIT_LIMIT ?? 400000);
/**
 * What a request is counted as before it is made: a credit a character for
 * speech, and 40 credits a second for a sound effect of a set length, which is
 * what the service's documentation says. On the account this was first run
 * on, effects were in fact charged at 10 a second, so the ledger over-counts
 * them; `actuallySpent` asks the account itself.
 */
export const CREDITS = { perCharacter: 1, perSecondOfSound: 40 };

/** Credits the account says it has used since this work began, or null if that is not recorded. */
export function actuallySpent(usedNow) {
  const baseline = path.join(auditions, "baseline.json");
  return existsSync(baseline) ? usedNow - readJson(baseline).accountUsedBeforeThisWork : null;
}

export const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
export const writeJson = (file, value) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const hash8 = (value) => sha256(JSON.stringify(value)).slice(0, 8);

export function ledger() {
  return existsSync(ledgerFile) ? readJson(ledgerFile) : [];
}

export const spent = () => ledger().reduce((total, entry) => total + entry.credits, 0);

/** Refuse a spend that would pass the limit. Called before every request that costs credits. */
export function mayISpend(credits, what) {
  const already = spent();
  if (already + credits > CREDIT_LIMIT) {
    throw new Error(`Stopping: ${what} would cost about ${credits} credits, and ${already} are spent already. The limit is ${CREDIT_LIMIT}.`);
  }
}

export function record(entry) {
  writeJson(ledgerFile, [...ledger(), { when: new Date().toISOString(), ...entry }]);
}

export function readManifest() {
  return existsSync(manifestFile) ? readJson(manifestFile) : { service: "ElevenLabs", narration: null, sounds: [] };
}

/** What the manifest says of a shipped file: its size, its hash, and what was measured of it. */
export function shipped(file, measured) {
  const bytes = readFileSync(path.join(content, file));
  const round = (n, places) => (n === null || n === undefined ? null : Math.round(n * 10 ** places) / 10 ** places);
  return { file, bytes: bytes.length, sha256: sha256(bytes), seconds: round(measured.seconds, 3), lufs: round(measured.lufs, 1), peakDb: round(measured.peakDb, 1) };
}
