// The ElevenLabs CLI (@elevenlabs/cli), called as a program. Nothing here
// reads, holds or prints a key: the CLI keeps its own sign-in in the system
// keychain, and this file only passes it requests and reads its answers.

import { execFile, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const BIG = 256 * 1024 * 1024;

/** Where the CLI is: ELEVENLABS_CLI, then the PATH, then npm's global folder. */
export function findCli() {
  if (process.env.ELEVENLABS_CLI) return process.env.ELEVENLABS_CLI;
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (dir && existsSync(path.join(dir, "elevenlabs"))) return path.join(dir, "elevenlabs");
  }
  try {
    const prefix = execFileSync("npm", ["prefix", "-g"], { encoding: "utf8" }).trim();
    if (existsSync(path.join(prefix, "bin", "elevenlabs"))) return path.join(prefix, "bin", "elevenlabs");
  } catch {
    // Fall through to the message below.
  }
  throw new Error("The ElevenLabs CLI was not found. Install @elevenlabs/cli, or set ELEVENLABS_CLI to where it is.");
}

/** Run the CLI and read its JSON answer. An error from the service is thrown with the service's own words. */
async function call(args) {
  let stdout;
  try {
    ({ stdout } = await run(findCli(), [...args, "--format", "json"], { maxBuffer: BIG }));
  } catch (err) {
    stdout = err.stdout || "";
    if (!stdout) throw new Error(`The ElevenLabs CLI failed: ${String(err.stderr || err.message).slice(0, 400)}`);
  }
  let answer;
  try {
    answer = JSON.parse(stdout);
  } catch {
    throw new Error(`The ElevenLabs CLI did not answer in JSON: ${stdout.slice(0, 200)}`);
  }
  if (answer && answer.error) throw new Error(`ElevenLabs refused (${answer.error.code}): ${answer.error.message}`);
  return answer;
}

export async function cliVersion() {
  const { stdout } = await run(findCli(), ["--version"]);
  return stdout.trim();
}

/** Whether the CLI is signed in. It is asked; the credential itself is never read here. */
export async function signedIn() {
  const status = await call(["auth", "status"]);
  return (status.schemes ?? []).some((scheme) => scheme.logged_in === true);
}

/** The account's tier and how many credits it has used and may use this period. */
export async function subscription() {
  const s = await call(["user", "subscription", "get"]);
  return { tier: s.tier, status: s.status, used: s.character_count, limit: s.character_limit };
}

/**
 * Speech with the time of every character.
 * Returns the audio, the alignment for the text as sent, and the alignment for the text as the service normalised it.
 */
export async function speak({ voiceId, format, body }) {
  const answer = await call([
    "text-to-speech", "convert_with_timestamps", "--no-extract",
    "--voice-id", voiceId, "--output-format", format, "--json", JSON.stringify(body),
  ]);
  if (!answer.audio_base64) throw new Error("ElevenLabs returned no audio.");
  return { audio: Buffer.from(answer.audio_base64, "base64"), alignment: answer.alignment ?? null, normalized: answer.normalized_alignment ?? null };
}

/** One sound effect, written to `file`. */
export async function soundEffect({ format, body, file }) {
  try {
    await run(findCli(), ["text-to-sound-effects", "convert", "--output-format", format, "-o", file, "--json", JSON.stringify(body)], { maxBuffer: BIG });
  } catch (err) {
    const said = String(err.stdout || err.stderr || err.message);
    let message = said.slice(0, 400);
    try {
      message = JSON.parse(said).error.message;
    } catch {
      // Not JSON: keep the start of whatever it said.
    }
    throw new Error(`ElevenLabs refused the sound effect: ${message}`);
  }
}
