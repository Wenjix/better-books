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
  title?: string;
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
  if (n.title !== undefined && !isText(n.title)) out.push("A note title must be text.");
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

/** A ribbon carries one short line. */
export const LINK_WORD_LIMIT = 12;
/** One ribbon to a plate: a second would compete with it. */
export const LINKS_PER_PLATE = 1;

/** A way from one plate to another, shown as a ribbon inside the first. */
export interface PlateLink {
  to: string;
  label: string;
}

/** How a plate hangs and opens: the numbers a plate may set for itself. */
export interface PlateShape {
  /** Distance from the eye to the flat canvas, metres. */
  D0: number;
  /** Distances that the nearest and farthest depth map to, metres. */
  near: number;
  far: number;
  /** Horizontal angle the open relief wraps to, degrees. */
  coverageDeg: number;
}

type ShapeOverrides = { coverageDeg?: unknown; near?: unknown; far?: unknown; d0?: unknown };

/** What each override may be. Outside these a plate would be unreadable, or behind the viewer. */
const SHAPE_RANGES = { coverageDeg: [20, 180], near: [0.3, 50], far: [1, 200], d0: [0.5, 20] } as const;
type ShapeKey = keyof typeof SHAPE_RANGES;

const within = (value: unknown, key: ShapeKey): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= SHAPE_RANGES[key][0] && value <= SHAPE_RANGES[key][1];

/**
 * The numbers a plate hangs and opens by: its own where meta.json sets them,
 * the shared tunables where it does not. A value that makes no sense is
 * passed over, so a slip in a content file can never draw a broken plate.
 *
 * `forced` names the shared numbers that were set from the URL (D0, near,
 * far, coverageDeg). Those win over the plate's own, so that any plate can be
 * tuned on a headset without a rebuild.
 */
export function plateShape(meta: ShapeOverrides, defaults: PlateShape, forced: ReadonlySet<string> = new Set()): PlateShape {
  const take = (key: ShapeKey, shared: keyof PlateShape): number =>
    !forced.has(shared) && within(meta[key], key) ? (meta[key] as number) : defaults[shared];
  const shape = {
    D0: take("d0", "D0"),
    near: take("near", "near"),
    far: take("far", "far"),
    coverageDeg: take("coverageDeg", "coverageDeg"),
  };
  if (shape.near >= shape.far) {
    shape.near = defaults.near;
    shape.far = defaults.far;
  }
  return shape;
}

/**
 * Everything wrong with a plate's shape overrides. Empty when they are fine,
 * or absent. Given the shared numbers, a plate that sets only `near` or only
 * `far` is also checked against the shared distance it will be paired with:
 * otherwise the pair would be passed over when the plate is drawn, and
 * content that checked clean would open at depths nobody chose.
 */
export function shapeProblems(meta: ShapeOverrides, defaults?: PlateShape): string[] {
  const out: string[] = [];
  for (const key of Object.keys(SHAPE_RANGES) as ShapeKey[]) {
    if (meta[key] !== undefined && !within(meta[key], key)) {
      out.push(`${key} must be a number from ${SHAPE_RANGES[key][0]} to ${SHAPE_RANGES[key][1]}.`);
    }
  }
  const near = within(meta.near, "near") ? meta.near : defaults?.near;
  const far = within(meta.far, "far") ? meta.far : defaults?.far;
  const set = meta.near !== undefined || meta.far !== undefined;
  if (set && near !== undefined && far !== undefined && near >= far) {
    const shared = (key: "near" | "far"): string => (meta[key] === undefined ? ", the shared value" : "");
    out.push(`near (${near}${shared("near")}) must be less than far (${far}${shared("far")}).`);
  }
  return out;
}

/** Everything wrong with one link out of plate `from`. `plates` are the plate folders that exist. */
export function linkProblems(link: unknown, from: string, plates: string[]): string[] {
  if (!link || typeof link !== "object") return ["a link must be an object with \"to\" and \"label\"."];
  const l = link as Partial<PlateLink>;
  if (!isText(l.to)) return ["a link has no \"to\"."];
  const out: string[] = [];
  if (l.to === from) out.push(`the link to "${l.to}" leads to itself.`);
  else if (!plates.includes(l.to)) out.push(`links to "${l.to}", but there is no plates/${l.to} folder.`);
  if (!isText(l.label)) out.push(`the link to "${l.to}" has no label.`);
  else if (wordCount(l.label) > LINK_WORD_LIMIT) {
    out.push(`the link to "${l.to}" has a label of ${wordCount(l.label)} words; the limit is ${LINK_WORD_LIMIT}.`);
  }
  return out;
}
