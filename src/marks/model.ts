import type { Direction } from "../notes/placement.js";

/**
 * What a mark is, and the rules about marks that the browser and the server
 * share. Nothing here touches the network, storage or the 3D scene.
 */

/** A reaction pinned to a point of a plate's picture. `u`, `v` are image coordinates: v from the top. */
export interface Mark {
  id: string;
  plate: string;
  u: number;
  v: number;
  kind: number;
  emblem: number;
  colour: number;
  createdAt: string;
  likes: number;
  /** Set only by the service, only when the asking device left this mark. Display fields alone cannot prove ownership. */
  own?: boolean;
}

/** What a browser sends to leave a mark. The server adds the id and the time. */
export interface NewMark {
  u: number;
  v: number;
  kind: number;
  emblem: number;
  colour: number;
  device: string;
}

/** The six marks. Nobody types: a reader picks one of these. */
export const KINDS = [
  "Look here",
  "This stayed with me",
  "I didn't expect this",
  "Beautiful",
  "Terrible",
  "I don't understand this",
] as const;

/**
 * The words shown when a reader points at a mark: its kind, and whether it is
 * their own. The emblem drawn beside every mark says whose it is; "yours" is
 * the one place that is put into words. A count of likes shows only while
 * likes are on.
 */
export function markLabel(kind: number, o: { own: boolean; likes: number; likesOn: boolean }): string {
  const label: string = KINDS[kind] ?? "";
  if (!label) return "";
  const parts = [label];
  if (o.own) parts.push("yours");
  if (o.likesOn && o.likes > 0) parts.push(String(o.likes));
  return parts.join(" · ");
}

export const EMBLEM_COUNT = 12;
export const COLOUR_COUNT = 6;
export const MARKS_PER_DEVICE = 3;
/** The scene never draws more marks than this. */
export const VISIBLE_MARKS = 40;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIELDS = ["u", "v", "kind", "emblem", "colour", "device"] as const;

const isUnit = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
const isIndex = (n: unknown, count: number): boolean => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < count;

/** Accepts exactly the six fields of a new mark, each in range. Anything else is refused, with a reason. */
export function validateNewMark(body: unknown): { ok: true; value: NewMark } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("The body must be a JSON object.");
  const b = body as Record<string, unknown>;
  for (const key of Object.keys(b)) {
    if (!(FIELDS as readonly string[]).includes(key)) return fail(`Unknown field "${key}".`);
  }
  if (!isUnit(b.u)) return fail("u must be a number from 0 to 1.");
  if (!isUnit(b.v)) return fail("v must be a number from 0 to 1.");
  if (!isIndex(b.kind, KINDS.length)) return fail(`kind must be a whole number from 0 to ${KINDS.length - 1}.`);
  if (!isIndex(b.emblem, EMBLEM_COUNT)) return fail(`emblem must be a whole number from 0 to ${EMBLEM_COUNT - 1}.`);
  if (!isIndex(b.colour, COLOUR_COUNT)) return fail(`colour must be a whole number from 0 to ${COLOUR_COUNT - 1}.`);
  if (typeof b.device !== "string" || !UUID.test(b.device)) return fail("device must be a UUID.");
  return {
    ok: true,
    value: { u: b.u as number, v: b.v as number, kind: b.kind as number, emblem: b.emblem as number, colour: b.colour as number, device: b.device },
  };
}

export const isDeviceId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/**
 * Which marks to draw, in order: the reader's own first (newest first), then
 * everyone else's by likes and then by recency, up to `limit`.
 */
export function chooseVisible(marks: Mark[], own: Set<string>, limit = VISIBLE_MARKS): Mark[] {
  const unique = [...new Map(marks.map((m) => [m.id, m])).values()];
  const newest = (a: Mark, b: Mark): number => b.createdAt.localeCompare(a.createdAt);
  const mine = unique.filter((m) => own.has(m.id)).sort(newest);
  const others = unique.filter((m) => !own.has(m.id)).sort((a, b) => b.likes - a.likes || newest(a, b));
  return [...mine, ...others].slice(0, limit);
}

/** Marks that arrived since the last visit, not counting the reader's own. */
export function returnCount(newSince: number, ownSince: number): number {
  return Math.max(0, newSince - ownSince);
}

/**
 * Keep a mark from landing on top of another: if it is within `minDeg` of
 * one already drawn, move it straight away from that one, out to `minDeg`.
 */
export function nudgeApart(direction: Direction, others: Direction[], minDeg: number): Direction {
  const clear = (c: Direction): boolean => others.every((o) => Math.hypot(c.az - o.az, c.el - o.el) >= minDeg - 1e-9);
  let d = direction;
  for (let pass = 0; pass < 6; pass++) {
    const crowding = others.find((o) => Math.hypot(d.az - o.az, d.el - o.el) < minDeg - 1e-9);
    if (!crowding) return d;
    let az = d.az - crowding.az;
    let el = d.el - crowding.el;
    const length = Math.hypot(az, el);
    if (length < 1e-6) {
      az = 1;
      el = 0;
    } else {
      az /= length;
      el /= length;
    }
    d = { az: crowding.az + az * minDeg, el: crowding.el + el * minDeg };
  }
  if (clear(d)) return d;
  // Pushed from one neighbour into another and back. Look outwards from where it
  // was meant to go, ring by ring, and take the first place with room.
  for (let ring = 1; ring <= 16; ring++) {
    const radius = ring * minDeg * 0.5;
    for (let step = 0; step < 16; step++) {
      const angle = (step / 16) * Math.PI * 2;
      const candidate = { az: direction.az + radius * Math.cos(angle), el: direction.el + radius * Math.sin(angle) };
      if (clear(candidate)) return candidate;
    }
  }
  return d;
}

/** The line in the page margin before a plate is opened. */
export function countLine(readers: number, fresh: number): string {
  if (readers === 0) return "No reader has marked the plate ahead yet";
  const who = readers === 1 ? "1 reader" : `${readers} readers`;
  if (fresh <= 0) return `${who} left marks in the plate ahead`;
  return `${who} \u00b7 ${fresh} new ${fresh === 1 ? "mark" : "marks"} since your visit`;
}

/** The bookplates of the readers who marked a plate most lately, each once, the reader's own left out. */
export function recentReaders(marks: Mark[], own: Set<string>, limit: number): { emblem: number; colour: number }[] {
  const seen = new Set<string>();
  const readers: { emblem: number; colour: number }[] = [];
  const latest = marks.filter((m) => !own.has(m.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const m of latest) {
    const key = `${m.emblem}.${m.colour}`;
    if (seen.has(key)) continue;
    seen.add(key);
    readers.push({ emblem: m.emblem, colour: m.colour });
    if (readers.length >= limit) break;
  }
  return readers;
}
