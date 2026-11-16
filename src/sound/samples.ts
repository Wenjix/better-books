import { contentUrl } from "../content/content.js";
import { DEADLINES, withTimeout } from "../content/timeout.js";
import { parseWav } from "../content/wav.js";
import { problems } from "../platform/problems.js";
import type { InterfaceSound } from "./synth.js";

/**
 * The recorded sounds: the ambient bed, the distant guns and the sounds the
 * interface makes, as files in content/audio.
 *
 * They are fetched in the background once there is an audio context, which is
 * after the reader's first gesture, and never waited on. Until a file has
 * arrived the synthesised sound it replaces is used, and if it never arrives
 * the synthesised one simply stays: nothing depends on any of these files.
 */

/** Which file each sound of the interface plays. */
export const SAMPLE_FOR: Record<InterfaceSound, string> = {
  pageTurn: "page_turn",
  lift: "plate_lift",
  open: "plate_open",
  close: "plate_close",
  pinch: "pinch",
  note: "note_open",
  mark: "mark_place",
};

export const AMBIENT = "ambient_field";

export interface SoundFile {
  id: string;
  group: string;
  /** Path under the content folder. */
  file: string;
  loop: boolean;
  /** How long it lasts. Unknown counts as very long, so it is fetched after the short ones. */
  seconds: number;
}

/** The sounds a manifest (content/audio/audio.json) names. Anything not whole is left out. */
export function readSounds(manifest: unknown): SoundFile[] {
  const list = (manifest as { sounds?: unknown } | null)?.sounds;
  if (!Array.isArray(list)) return [];
  const sounds: SoundFile[] = [];
  for (const entry of list) {
    const { id, group, file, loop, seconds } = (entry ?? {}) as Record<string, unknown>;
    if (typeof id !== "string" || typeof group !== "string" || typeof file !== "string") continue;
    // The file becomes part of an address: plain paths under the content folder only.
    if (!/^[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(file) || file.includes("..")) continue;
    sounds.push({ id, group, file, loop: loop === true, seconds: typeof seconds === "number" && seconds > 0 ? seconds : Number.POSITIVE_INFINITY });
  }
  return sounds;
}

/**
 * The order to fetch them in: the shortest first, the looping bed last. A
 * pinch needs its click at once; a gun is not due until a plate is open.
 */
export function loadOrder(sounds: SoundFile[]): SoundFile[] {
  return [...sounds].sort((a, b) => Number(a.loop) - Number(b.loop) || a.seconds - b.seconds);
}

export const cannonIds = (ids: Iterable<string>): string[] => [...ids].filter((id) => id.startsWith("cannon_")).sort();

/** Which of `count` things to play next: any but the last one played, if there is another. -1 for none. */
export function nextOf(count: number, last: number, random: () => number): number {
  if (count <= 0) return -1;
  if (count === 1) return 0;
  const others = last >= 0 && last < count ? count - 1 : count;
  const pick = Math.min(others - 1, Math.floor(random() * others));
  return last >= 0 && last < count && pick >= last ? pick + 1 : pick;
}

export class Samples {
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly groups = new Map<string, string>();
  private lastCannon = -1;

  constructor(
    private readonly ctx: AudioContext,
    /** Called as each sound becomes ready to play. */
    private readonly onReady: (id: string) => void = () => {},
    /** How long one sound may take, from asking for it to having it decoded, milliseconds. */
    private readonly deadline: number = DEADLINES.sound,
  ) {}

  get(id: string): AudioBuffer | undefined {
    return this.buffers.get(id);
  }

  /** The group a loaded sound belongs to: its level was set for that group. */
  groupOf(id: string): string | undefined {
    return this.groups.get(id);
  }

  /** One of the guns that has loaded, never the same twice running. Undefined if none has. */
  cannon(): AudioBuffer | undefined {
    const ids = cannonIds(this.buffers.keys());
    this.lastCannon = nextOf(ids.length, this.lastCannon, Math.random);
    return this.lastCannon < 0 ? undefined : this.buffers.get(ids[this.lastCannon]);
  }

  /** Fetch and decode everything the manifest names, two at a time. Never throws. */
  async load(): Promise<void> {
    let sounds: SoundFile[];
    try {
      const response = await withTimeout(fetch(contentUrl("audio/audio.json")), DEADLINES.json, "the list of sounds");
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      sounds = readSounds(await response.json());
    } catch (err) {
      problems.note("The recorded sounds could not be listed; the synthesised ones are used.", err);
      return;
    }
    const queue = loadOrder(sounds);
    const worker = async (): Promise<void> => {
      for (let sound = queue.shift(); sound; sound = queue.shift()) {
        try {
          // The deadline covers the whole of it: a server can send its headers at once and then
          // stall on the body, and a sound that stalled would hold up every sound behind it.
          const buffer = await withTimeout(this.fetchOne(sound), this.deadline, `the sound "${sound.id}"`);
          this.buffers.set(sound.id, buffer);
          this.groups.set(sound.id, sound.group);
          this.onReady(sound.id);
        } catch (err) {
          problems.note(`The sound "${sound.id}" did not load; the synthesised one is used.`, err);
        }
      }
    };
    await Promise.all([worker(), worker()]);
  }

  /** Fetch one sound and decode it. */
  private async fetchOne(sound: SoundFile): Promise<AudioBuffer> {
    const response = await fetch(contentUrl(sound.file));
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const bytes = await response.arrayBuffer();
    if (!sound.loop) return this.ctx.decodeAudioData(bytes);
    // A loop is read sample for sample and played at its own rate. The browser's decoder
    // would resample it to the output rate first, and smear the two ends the loop joins at.
    const wav = parseWav(new Uint8Array(bytes));
    const buffer = this.ctx.createBuffer(1, wav.samples.length, wav.sampleRate);
    buffer.getChannelData(0).set(wav.samples);
    return buffer;
  }
}
