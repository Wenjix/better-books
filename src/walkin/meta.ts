/**
 * A plate's walk-in, as its meta.json gives it: a short clip that carries the
 * painting on from the picture, made by a world model, and the words shown
 * with it.
 *
 * `npm run walkin:prep` makes the clip and prints everything here that can be
 * measured. The label, the caption and the credit are written by hand.
 */
export interface Walkin {
  /** The clip, relative to the plate's folder. H.264 in an MP4, no sound. */
  file: string;
  /** How long it runs, and how many frames a second. */
  seconds: number;
  fps: number;
  /** Its size, pixels. */
  width: number;
  height: number;
  /**
   * The part of the plate's picture its first frame shows, as shares of the
   * picture: x from the left edge, y from the TOP. The clip is drawn there.
   */
  rect: { x: number; y: number; width: number; height: number };
  /** How well its first frame matched the picture there when it was prepared: 1 is the same picture. */
  match?: number;
  /** Its size and hash, so the content check can tell the file is the one that was prepared. */
  bytes?: number;
  sha256?: string;
  /** What the plaque says: the thing to pinch. */
  label: string;
  /** What is said while the clip plays: that from here it is a model's work, not the painter's. */
  caption: string;
  /** What made the clip. Shown on the credits page. */
  credit: string;
}

/** A clip longer than this is not a moment inside a plate any more. */
export const WALKIN_SECONDS_LIMIT = 30;
/** The largest clip the content check lets through, bytes. It is fetched only when a plate that has one is opened. */
export const WALKIN_BYTES_LIMIT = 8_000_000;
/** The plaque carries a few words; the caption one short line. */
export const WALKIN_LABEL_WORDS = 6;
export const WALKIN_CAPTION_WORDS = 14;

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** Everything wrong with a walk-in entry. Empty when it is fine. */
export function walkinProblems(entry: unknown): string[] {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return ["walkin must be an object, as npm run walkin:prep prints it."];
  const w = entry as Partial<Walkin>;
  const out: string[] = [];
  // The name becomes part of a file path, so only a plain name is taken.
  if (!isText(w.file) || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.mp4$/.test(w.file)) out.push("walkin: file must be the plain name of an .mp4 in the plate's folder.");
  if (!isNumber(w.seconds) || w.seconds <= 0 || w.seconds > WALKIN_SECONDS_LIMIT) out.push(`walkin: seconds must be a number above 0 and no more than ${WALKIN_SECONDS_LIMIT}.`);
  if (!isNumber(w.fps) || w.fps <= 0 || w.fps > 120) out.push("walkin: fps must be a number above 0.");

  const r = w.rect as Partial<Walkin["rect"]> | undefined;
  if (!r || typeof r !== "object" || ![r.x, r.y, r.width, r.height].every(isNumber) || r.width! <= 0 || r.height! <= 0 || r.x! < 0 || r.y! < 0) {
    out.push("walkin: rect must give x, y, width and height as shares of the picture, with a width and a height above 0.");
  } else if (r.x! + r.width! > 1.001 || r.y! + r.height! > 1.001) {
    out.push("walkin: rect must lie inside the picture: x + width and y + height can be no more than 1.");
  }

  if (!isText(w.label)) out.push("walkin: there is no label. It is what the plaque says.");
  else if (words(w.label) > WALKIN_LABEL_WORDS) out.push(`walkin: the label is ${words(w.label)} words; the limit is ${WALKIN_LABEL_WORDS}.`);
  if (!isText(w.caption)) out.push("walkin: there is no caption. It tells the reader the clip is a model's work.");
  else if (words(w.caption) > WALKIN_CAPTION_WORDS) out.push(`walkin: the caption is ${words(w.caption)} words; the limit is ${WALKIN_CAPTION_WORDS}.`);
  if (!isText(w.credit)) out.push("walkin: there is no credit. Every clip needs one, for the credits page.");
  return out;
}

/** A plate's walk-in, if it has a good one. One that breaks a rule is passed over: the plate opens as it always did. */
export function readWalkin(meta: { walkin?: unknown }): Walkin | null {
  if (meta.walkin === undefined) return null;
  return walkinProblems(meta.walkin).length === 0 ? (meta.walkin as Walkin) : null;
}
