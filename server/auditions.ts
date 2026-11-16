import { execFile, execFileSync } from "node:child_process";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

/**
 * The audition page's helper, inside the dev server only. It lists what is in
 * auditions/ (every generation the audio scripts have kept), serves those
 * files to be played, and records which take is the keeper for each sound.
 *
 * Choosing a keeper writes its name under "keep" in sfx.json and remakes the
 * shipped file from it. That never asks the service for anything: nothing
 * done from the page can spend a credit.
 *
 * It changes files, so it answers only the audition page itself: a request
 * from this machine, from this server's own pages, and a change only as
 * JSON. The dev server listens on the whole network, and any web page open
 * in the same browser can post to localhost; neither may reach this.
 */

const AUDIO = /\.(mp3|wav)$/;
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export interface Asker {
  method?: string;
  /** The Host header: this server's own address as the browser used it. */
  host?: string;
  origin?: string;
  secFetchSite?: string;
  contentType?: string;
  remoteAddress?: string;
}

/** Why a request is refused, or null if it may be answered. */
export function refusal(asker: Asker): string | null {
  if (!asker.remoteAddress || !LOOPBACK.has(asker.remoteAddress)) return "The audition helper answers only this machine.";
  // A browser says where a request came from. Anything but this server's own pages is another site.
  const ownOrigins = asker.host ? [`https://${asker.host}`, `http://${asker.host}`] : [];
  if (asker.origin !== undefined && !ownOrigins.includes(asker.origin)) return "The audition helper does not answer a page from another site.";
  if (asker.secFetchSite !== undefined && asker.secFetchSite !== "same-origin" && asker.secFetchSite !== "none") return "The audition helper does not answer a page from another site.";
  // A change must be JSON: a page on another site cannot send that without the browser asking this server first.
  if (asker.method === "POST" && !/^application\/json\b/i.test(asker.contentType ?? "")) return "A change must be sent as JSON.";
  return null;
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

const readJson = (file: string): any => JSON.parse(readFileSync(file, "utf8"));
const list = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).filter((name) => AUDIO.test(name)).sort() : []);

/** The takes that count for each sound now, as the sfx script itself reckons them. Null if it could not say. */
function currentTakes(root: string): Record<string, string[]> | null {
  try {
    return JSON.parse(execFileSync(process.execPath, [path.join(root, "scripts", "sfx.mjs"), "--which"], { cwd: root, encoding: "utf8" }));
  } catch {
    return null;
  }
}

/** One remake at a time: two quick choices would otherwise write the same record, and the same scratch file, at once. */
let lastRemake: Promise<unknown> = Promise.resolve();

/** Run one of the audio scripts in a way that cannot spend: generation is switched off, and the credit limit is nothing. */
function remake(root: string, script: string, args: string[]): Promise<string> {
  const run = lastRemake.then(() => remakeNow(root, script, args));
  lastRemake = run.catch(() => {});
  return run;
}

function remakeNow(root: string, script: string, args: string[]): Promise<string> {
  return new Promise((resolve) => {
    execFile(process.execPath, [path.join(root, "scripts", script), ...args], { cwd: root, env: { ...process.env, ELEVEN_CREDIT_LIMIT: "0" }, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      // The script's own words for what stopped it: the line that begins "Error:".
      const why = String(stderr || "").split("\n").find((line) => /^\s*Error: /.test(line))?.replace(/^\s*Error: /, "") ?? String(err?.message ?? "").slice(0, 200);
      resolve(err ? `It could not be remade. ${why}` : stdout.trim().split("\n").filter(Boolean).slice(-3).join("\n"));
    });
  });
}

export async function serveAuditions(req: IncomingMessage, res: ServerResponse, root: string): Promise<void> {
  const refused = refusal({
    method: req.method,
    host: req.headers.host,
    origin: req.headers.origin,
    secFetchSite: req.headers["sec-fetch-site"] as string | undefined,
    contentType: req.headers["content-type"],
    remoteAddress: req.socket.remoteAddress,
  });
  if (refused) return json(res, 403, { error: refused });

  const auditions = path.join(root, "auditions");
  const content = path.join(root, "public", "content");
  const url = new URL(req.url ?? "/", "http://localhost");
  const sfxFile = path.join(content, "audio", "sfx.json");
  const narrationFile = path.join(content, "audio", "narration.json");
  const manifestFile = path.join(content, "audio", "audio.json");

  if (req.method === "GET" && url.pathname === "/__auditions/list") {
    const sfx = readJson(sfxFile);
    const narration = readJson(narrationFile);
    const manifest = existsSync(manifestFile) ? readJson(manifestFile) : { sounds: [], narration: null };
    const shipped = new Map<string, any>((manifest.sounds ?? []).map((entry: any) => [entry.id, entry]));
    // The reading each voice would use with the settings as they are now. An older reading, made with
    // other settings, can be played but not switched to: switching would make a new one, and cost credits.
    let current: Record<string, (string | null)[]> = {};
    try {
      current = JSON.parse(execFileSync(process.execPath, [path.join(root, "scripts", "narration.mjs"), "--which"], { cwd: root, encoding: "utf8" }));
    } catch {
      // Without it no reading is offered to switch to; they can all still be played.
    }
    const currentReadings = new Set(Object.values(current).flat().filter(Boolean));
    const countsNow = currentTakes(root);
    json(res, 200, {
      sounds: sfx.sounds.map((sound: any) => ({
        id: sound.id,
        prompt: sound.prompt,
        seconds: sound.seconds ?? null,
        secondsFrom: sound.secondsFrom ?? null,
        loop: sound.loop === true,
        shipped: shipped.get(sound.id) ?? null,
        // By what ships, not by what was once chosen: after a description or a length changes, the old
        // keeper no longer counts, and the take that ships in its place was picked by measurement.
        keeper: shipped.get(sound.id) ? path.basename(shipped.get(sound.id).source) : null,
        chosenByEar: shipped.get(sound.id)?.chosen === "kept by ear",
        takes: list(path.join(auditions, "sfx", sound.id)).map((name) => ({ name, current: countsNow ? (countsNow[sound.id] ?? []).includes(name) : true })),
      })),
      narration: {
        voice: narration.voice,
        model: narration.model,
        voices: Object.keys(narration.voices),
        shipped: manifest.narration ?? null,
        firstSentences: list(path.join(auditions, "voices")),
        readings: list(path.join(auditions, "narration"))
          .filter((name) => !name.startsWith("first-sentence") && !name.includes("__probe"))
          .map((name) => ({ name, voice: name.split("__")[1], current: currentReadings.has(name) })),
      },
    });
    return;
  }

  if (req.method === "GET" && url.pathname.startsWith("/__auditions/file/")) {
    // Only a file that the listing above would show: nothing else under auditions/, and nothing outside it.
    const relative = decodeURIComponent(url.pathname.slice("/__auditions/file/".length));
    const full = path.resolve(auditions, relative);
    if (!full.startsWith(auditions + path.sep) || !AUDIO.test(full) || !existsSync(full) || !statSync(full).isFile()) return json(res, 404, { error: "No such take." });
    res.statusCode = 200;
    res.setHeader("content-type", full.endsWith(".wav") ? "audio/wav" : "audio/mpeg");
    res.setHeader("cache-control", "no-store");
    createReadStream(full).pipe(res);
    return;
  }

  if (req.method === "POST" && url.pathname === "/__auditions/keep") {
    let body = "";
    for await (const chunk of req) body += chunk;
    let asked: { id?: unknown; take?: unknown; voice?: unknown };
    try {
      asked = JSON.parse(body);
    } catch {
      return json(res, 400, { error: "Not JSON." });
    }
    if (typeof asked.voice === "string") {
      const narration = readJson(narrationFile);
      // A voice the config itself lists, and nothing inherited: "constructor" is not a voice.
      if (!Object.prototype.hasOwnProperty.call(narration.voices, asked.voice)) return json(res, 400, { error: "No such voice." });
      // Only a voice whose whole reading is already in auditions/ can be switched to from here: that costs nothing.
      const said = await remake(root, "narration.mjs", ["--voice", asked.voice]);
      return json(res, 200, { voice: asked.voice, said });
    }
    const sfx = readJson(sfxFile);
    const sound = sfx.sounds.find((entry: any) => entry.id === asked.id);
    if (!sound || typeof asked.take !== "string" || !list(path.join(auditions, "sfx", sound.id)).includes(asked.take)) return json(res, 400, { error: "No such sound or take." });
    // A take made for another description or length cannot be the keeper: the script would not ship it.
    const countsNow = currentTakes(root);
    if (countsNow && !(countsNow[sound.id] ?? []).includes(asked.take)) return json(res, 400, { error: "That take was made for another description or length. Run `npm run sfx` to make new ones." });
    sfx.keep = { ...(sfx.keep ?? {}), [sound.id]: asked.take };
    // Written back as it is kept by hand: one sound to a line.
    const text = JSON.stringify(sfx, null, 2)
      .replace(/\{\s*\n\s*"id": ([\s\S]*?)\n\s*\}/g, (_m, rest: string) => `{ "id": ${rest.replace(/\s*\n\s*/g, " ")} }`)
      .replace(/"(\w+)": \{\s*\n\s*("by"[\s\S]*?)\n\s*\}/g, (_m, name: string, rest: string) => `"${name}": { ${rest.replace(/\s*\n\s*/g, " ")} }`)
      .replace(/\[\s*\n\s*("wav_[\s\S]*?)\n\s*\]/g, (_m, rest: string) => `[${rest.replace(/\s*\n\s*/g, " ")}]`);
    writeFileSync(sfxFile, `${text}\n`);
    const said = await remake(root, "sfx.mjs", ["--no-generate", "--only", sound.id]);
    return json(res, 200, { id: sound.id, keeper: asked.take, said });
  }

  json(res, 404, { error: "Not found." });
}
