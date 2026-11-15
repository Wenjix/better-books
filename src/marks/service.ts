import { MARKS_PER_DEVICE, type Mark, isDeviceId, validateNewMark } from "./model.js";

/**
 * The marks service, as one function with no platform in it.
 *
 * It takes a plain description of a request, a store and an environment, and
 * returns a status and a JSON body. The Vercel functions in /api and the dev
 * server both call this, and the tests run it against a store in memory.
 *
 * A plate's marks live in one document per circle. Every write reads the
 * document, changes it and writes it back only if nobody else wrote in
 * between (the store compares an ETag). On a conflict it starts again.
 */

/** A mark as stored: with a salted hash of the device that left it, and of those that liked it. */
interface StoredMark extends Mark {
  d: string;
  likedBy?: string[];
}

export interface PlateDoc {
  marks: StoredMark[];
  /** Accepted writes in the last day: a hash of the address, and when. Feeds the rate limit and the budget. */
  writes: { a: string; t: number }[];
}

export interface MarksStore {
  read(key: string): Promise<{ doc: PlateDoc | null; etag: string | null }>;
  /** Write only if the document still has this ETag (null: only if it does not exist). False on a conflict. */
  write(key: string, doc: PlateDoc, etag: string | null): Promise<boolean>;
}

export interface ServiceEnv {
  /** Namespace for the marks: "competition" in production, "dev" everywhere else. */
  circle: string;
  /** Secret mixed into every hash, so stored hashes cannot be matched to device ids. */
  salt: string;
  /** The plates that may hold marks. */
  plates: string[];
  likes: boolean;
  /** Accepted writes per plate per day. Protects the storage quota. */
  dailyBudget: number;
  plateCap?: number;
  now(): number;
  newId(): string;
}

export interface ServiceRequest {
  method: string;
  /** Path and query, such as /api/plates/hess/count?since=... */
  path: string;
  host: string;
  origin: string | null;
  ip: string;
  body: string;
}

export interface ServiceResponse {
  status: number;
  // The body is JSON whose shape depends on the route.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

const MAX_BODY_BYTES = 1024;
const WRITES_PER_MINUTE = 10;
const PLATE_CAP = 5000;
const LIST_LIMIT = 200;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ATTEMPTS = 5;
const LIKES_BUDGET_SHARE = 0.5;

const CIRCLE_NAME = /^[a-z0-9-]{1,32}$/;

/**
 * Which circle of marks a deployment reads and writes. Production uses
 * "competition" and everything else "dev", unless MARKS_CIRCLE names another.
 * Nothing but production can ever name "competition": test marks stay out of it.
 */
export function resolveCircle(env: { VERCEL_ENV?: string; MARKS_CIRCLE?: string }): string {
  const production = env.VERCEL_ENV === "production";
  const asked = env.MARKS_CIRCLE;
  if (asked && CIRCLE_NAME.test(asked) && (production || asked !== "competition")) return asked;
  return production ? "competition" : "dev";
}

const error = (status: number, message: string): ServiceResponse => ({ status, body: { error: message } });

async function hash(salt: string, value: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${value}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What a reader is allowed to see of a mark: never who left it, only whether they did. */
function publicMark(m: StoredMark, own = false): Mark {
  return { id: m.id, plate: m.plate, u: m.u, v: m.v, kind: m.kind, emblem: m.emblem, colour: m.colour, createdAt: m.createdAt, likes: m.likes, own };
}

const keyOf = (env: ServiceEnv, plate: string): string => `marks/${env.circle}/${plate}.json`;

/** Checks every write shares: same origin, a small JSON body. Returns the parsed body or a refusal. */
function readBody(req: ServiceRequest): { value: unknown } | ServiceResponse {
  let sameOrigin = false;
  try {
    sameOrigin = !!req.origin && new URL(req.origin).host === req.host;
  } catch {
    sameOrigin = false;
  }
  if (!sameOrigin) return error(403, "Marks can only be left from this site.");
  if (new TextEncoder().encode(req.body).length > MAX_BODY_BYTES) return error(413, "The request is too large.");
  try {
    return { value: JSON.parse(req.body) };
  } catch {
    return error(400, "The body must be JSON.");
  }
}

/**
 * Read, change, write, and start again if someone else wrote first.
 * `change` returns a refusal, or the response to send once the write lands.
 * `repeated` answers a repeat of a write that already landed; it runs before
 * the limits, since a repeat writes nothing and cannot spend them.
 */
async function update(
  store: MarksStore,
  env: ServiceEnv,
  plate: string,
  address: string,
  change: (doc: PlateDoc, now: number) => { refuse: ServiceResponse } | { respond: () => ServiceResponse; write: boolean },
  /** The share of the day's budget this kind of write may use up. Marks may use all of it. */
  budgetShare = 1,
  repeated?: (doc: PlateDoc) => ServiceResponse | null,
): Promise<ServiceResponse> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { doc: found, etag } = await store.read(keyOf(env, plate));
    const now = env.now();
    const doc: PlateDoc = found ?? { marks: [], writes: [] };
    doc.writes = (doc.writes ?? []).filter((w) => now - w.t < DAY);

    const done = repeated?.(doc);
    if (done) return done;
    if (doc.writes.filter((w) => w.a === address && now - w.t < MINUTE).length >= WRITES_PER_MINUTE) {
      return error(429, "Too many marks from this address. Wait a minute.");
    }
    if (doc.writes.length >= env.dailyBudget * budgetShare) return error(429, "This plate has taken all the marks it can today.");

    const outcome = change(doc, now);
    if ("refuse" in outcome) return outcome.refuse;
    if (!outcome.write) return outcome.respond();
    doc.writes.push({ a: address, t: now });
    if (await store.write(keyOf(env, plate), doc, etag)) return outcome.respond();
  }
  return error(503, "The marks are busy. Try again in a moment.");
}

export async function handle(req: ServiceRequest, store: MarksStore, env: ServiceEnv): Promise<ServiceResponse> {
  const url = new URL(req.path, "http://service");
  const [api, group, id, action, extra] = url.pathname.split("/").filter(Boolean);
  if (api !== "api" || extra !== undefined) return error(404, "Not found.");

  // --- A plate's count and marks ------------------------------------------------
  if (group === "plates" && (action === "count" || action === "marks")) {
    const plate = id;
    const reading = req.method === "GET";
    const posting = req.method === "POST" && action === "marks";
    if (!reading && !posting) return error(405, "Method not allowed.");
    if (!env.plates.includes(plate)) return error(404, "No such plate.");

    if (reading) {
      const marks = (await store.read(keyOf(env, plate))).doc?.marks ?? [];
      if (action === "marks") {
        // `?device=` lets the service say which marks the asking reader left:
        // nothing else in the public view can, so a client must not guess.
        const device = url.searchParams.get("device");
        const reader = device !== null && isDeviceId(device) ? await hash(env.salt, device) : null;
        const newest = [...marks].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, LIST_LIMIT);
        return { status: 200, body: { marks: newest.map((m) => publicMark(m, m.d === reader)) } };
      }
      const since = url.searchParams.get("since");
      const sinceTime = since === null ? Number.NEGATIVE_INFINITY : Date.parse(since);
      if (Number.isNaN(sinceTime)) return error(400, "since must be an ISO date.");
      return {
        status: 200,
        body: {
          marks: marks.length,
          readers: new Set(marks.map((m) => m.d)).size,
          newSince: marks.filter((m) => Date.parse(m.createdAt) > sinceTime).length,
        },
      };
    }

    const body = readBody(req);
    if ("status" in body) return body;
    const checked = validateNewMark(body.value);
    if (!checked.ok) return error(400, checked.error);
    const { device, ...placed } = checked.value;
    const [reader, address, newId] = [await hash(env.salt, device), await hash(env.salt, req.ip), env.newId()];

    return update(store, env, plate, address, (doc, now) => {
      if (doc.marks.filter((m) => m.d === reader).length >= MARKS_PER_DEVICE) {
        return { refuse: error(409, "This reader has already left three marks in this plate.") };
      }
      if (doc.marks.length >= (env.plateCap ?? PLATE_CAP)) return { refuse: error(409, "This plate is full.") };
      const mark: StoredMark = { id: `${plate}.${newId}`, plate, ...placed, createdAt: new Date(now).toISOString(), likes: 0, d: reader };
      doc.marks.push(mark);
      return { write: true, respond: () => ({ status: 201, body: { mark: publicMark(mark, true) } }) };
    }, 1, (doc) => {
      // The same pinch again: a browser that gave up waiting for the first answer and tried once more.
      // It gets the mark it already left; nothing new is stored.
      const same = doc.marks.find((m) => m.d === reader && m.u === placed.u && m.v === placed.v && m.kind === placed.kind);
      return same ? { status: 200, body: { mark: publicMark(same, true) } } : null;
    });
  }

  // --- Liking a mark -------------------------------------------------------------
  if (group === "marks" && action === "like") {
    if (!env.likes) return error(404, "Not found.");
    if (req.method !== "POST") return error(405, "Method not allowed.");
    const plate = id.split(".")[0];
    if (!env.plates.includes(plate)) return error(404, "No such mark.");
    const body = readBody(req);
    if ("status" in body) return body;
    const value = body.value as { device?: unknown } | null;
    if (!value || typeof value !== "object" || Object.keys(value).some((k) => k !== "device") || !isDeviceId(value.device)) {
      return error(400, "The body must be { device } with a UUID.");
    }
    const [reader, address] = [await hash(env.salt, value.device), await hash(env.salt, req.ip)];

    return update(store, env, plate, address, (doc) => {
      const mark = doc.marks.find((m) => m.id === id);
      if (!mark) return { refuse: error(404, "No such mark.") };
      mark.likedBy = [...(mark.likedBy ?? []), reader];
      mark.likes = mark.likedBy.length;
      return { write: true, respond: () => ({ status: 200, body: { likes: mark.likes } }) };
      // Likes stop at half the day's budget, so they can never use up the room for marks.
    }, LIKES_BUDGET_SHARE, (doc) => {
      const mark = doc.marks.find((m) => m.id === id);
      return mark && (mark.likedBy ?? []).includes(reader) ? { status: 200, body: { likes: mark.likes } } : null;
    });
  }

  return error(404, "Not found.");
}
