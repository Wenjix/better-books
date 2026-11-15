/**
 * The rules content must follow, in one place. The loader uses them at run
 * time and `npm run check:content` uses them before a release.
 */

/** Largest picture the headset is asked to hold, pixels on the long side. */
export const MAX_TEXTURE = 4096;
/** A note is short enough to read at a glance. */
export const NOTE_WORD_LIMIT = 25;
/** More hotspots than this compete with the painting. */
export const NOTES_PER_PLATE = 4;

/**
 * A note pinned to a point of the plate's picture.
 * `u` and `v` are image coordinates, 0 to 1: u from the left edge, v from the TOP.
 */
export interface Note {
  id: string;
  u: number;
  v: number;
  /** What the reader sees. At most NOTE_WORD_LIMIT words. */
  text: string;
  /** Where the claim comes from. Never shown in the headset; it feeds the credits. */
  source: string;
}

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;

const isUnit = (value: unknown): boolean => typeof value === "number" && value >= 0 && value <= 1;
const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** Everything wrong with one note. Empty when it is fine. */
export function noteProblems(note: unknown): string[] {
  if (!note || typeof note !== "object") return ["a note must be an object."];
  const n = note as Partial<Note>;
  const name = isText(n.id) ? `note "${n.id}"` : "a note with no id";
  const out: string[] = [];
  if (!isText(n.id)) out.push("a note has no id.");
  if (!isUnit(n.u)) out.push(`${name}: u must be a number from 0 to 1.`);
  if (!isUnit(n.v)) out.push(`${name}: v must be a number from 0 to 1.`);
  if (!isText(n.text)) out.push(`${name} has no text.`);
  else if (wordCount(n.text) > NOTE_WORD_LIMIT) {
    out.push(`${name} is ${wordCount(n.text)} words; the limit is ${NOTE_WORD_LIMIT}.`);
  }
  if (!isText(n.source)) out.push(`${name} has no source. Every note needs one, for the credits.`);
  return out;
}
