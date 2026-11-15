import { describe, expect, it } from "vitest";
import { type MarksStore, type PlateDoc, type ServiceEnv, handle, resolveCircle } from "./service.js";

const DEVICE = "3f2b6c1e-9a47-4d0b-8c55-1e2f3a4b5c6d";
const device = (n: number): string => DEVICE.slice(0, -4) + n.toString(16).padStart(4, "0");

/** A store in memory, with the same optimistic locking as the real one. */
function memoryStore(): MarksStore & { docs: Map<string, { doc: PlateDoc; etag: number }>; conflictsToInject: number } {
  const docs = new Map<string, { doc: PlateDoc; etag: number }>();
  const store = {
    docs,
    conflictsToInject: 0,
    async read(key: string) {
      const found = docs.get(key);
      return found ? { doc: structuredClone(found.doc), etag: String(found.etag) } : { doc: null, etag: null };
    },
    async write(key: string, doc: PlateDoc, etag: string | null) {
      if (store.conflictsToInject > 0) {
        store.conflictsToInject -= 1;
        return false;
      }
      const found = docs.get(key);
      if ((found ? String(found.etag) : null) !== etag) return false;
      docs.set(key, { doc: structuredClone(doc), etag: (found?.etag ?? 0) + 1 });
      return true;
    },
  };
  return store;
}

function setup(overrides: Partial<ServiceEnv> = {}) {
  const store = memoryStore();
  let clock = Date.UTC(2026, 10, 15, 12, 0, 0);
  let serial = 0;
  const env: ServiceEnv = { circle: "dev", salt: "pepper", plates: ["hess", "test"], likes: true, dailyBudget: 300, now: () => clock, newId: () => `id${++serial}`, ...overrides };
  const call = (method: string, path: string, body?: unknown, extra: { ip?: string; origin?: string; raw?: string } = {}) =>
    handle({ method, path, host: "plates.example", origin: extra.origin ?? (method === "POST" ? "https://plates.example" : null), ip: extra.ip ?? "203.0.113.7", body: extra.raw ?? (body === undefined ? "" : JSON.stringify(body)) }, store, env);
  const post = (plate: string, n: number, extra: Parameters<typeof call>[3] = {}) =>
    call("POST", `/api/plates/${plate}/marks`, { u: 0.1 * (n % 9), v: 0.5, kind: n % 6, emblem: n % 12, colour: n % 6, device: device(n) }, extra);
  return { store, env, call, post, advance: (ms: number) => (clock += ms) };
}

describe("marks service: posting", () => {
  it("stores a mark and returns it with a server id and time, and no device", async () => {
    const { post } = setup();
    const res = await post("hess", 1);
    expect(res.status).toBe(201);
    expect(res.body.mark).toMatchObject({ id: "hess.id1", plate: "hess", kind: 1, likes: 0, createdAt: "2026-11-15T12:00:00.000Z" });
    expect(JSON.stringify(res.body)).not.toMatch(/device|3f2b6c1e/);
  });

  it.each([
    ["u out of range", { u: 2, v: 0.5, kind: 0, emblem: 0, colour: 0, device: DEVICE }],
    ["an unknown field", { u: 0.2, v: 0.5, kind: 0, emblem: 0, colour: 0, device: DEVICE, note: "hi" }],
    ["a device that is not a UUID", { u: 0.2, v: 0.5, kind: 0, emblem: 0, colour: 0, device: "x" }],
  ])("answers 400 to %s", async (_name, body) => {
    const { call } = setup();
    expect((await call("POST", "/api/plates/hess/marks", body)).status).toBe(400);
  });

  it("answers 400 to a body that is not JSON, and 413 to one over 1 KB", async () => {
    const { call } = setup();
    expect((await call("POST", "/api/plates/hess/marks", undefined, { raw: "{nope" })).status).toBe(400);
    expect((await call("POST", "/api/plates/hess/marks", undefined, { raw: JSON.stringify({ pad: "x".repeat(1100) }) })).status).toBe(413);
  });

  it("answers 404 for a plate that is not on the list", async () => {
    expect((await setup().post("lejeune", 1)).status).toBe(404);
  });

  it("answers 403 to a request from another origin, or with none", async () => {
    const { post } = setup();
    expect((await post("hess", 1, { origin: "https://elsewhere.example" })).status).toBe(403);
    expect((await post("hess", 1, { origin: "" })).status).toBe(403);
  });

  it("allows three marks per device per plate, then answers 409", async () => {
    const { call } = setup();
    const body = { u: 0.3, v: 0.3, kind: 0, emblem: 0, colour: 0, device: DEVICE };
    for (let i = 0; i < 3; i++) expect((await call("POST", "/api/plates/hess/marks", { ...body, u: 0.3 + i * 0.1 })).status).toBe(201);
    const fourth = await call("POST", "/api/plates/hess/marks", { ...body, u: 0.9 });
    expect(fourth.status).toBe(409);
    expect(fourth.body.error).toMatch(/three/i);
    expect((await call("POST", "/api/plates/test/marks", body)).status).toBe(201); // another plate has its own three
  });

  it("allows ten writes a minute per address, then answers 429 until the minute has passed", async () => {
    const { post, advance } = setup();
    for (let n = 0; n < 10; n++) expect((await post("hess", n)).status).toBe(201);
    expect((await post("hess", 10)).status).toBe(429);
    expect((await post("hess", 11, { ip: "198.51.100.9" })).status).toBe(201); // another address is not held up
    advance(61_000);
    expect((await post("hess", 12)).status).toBe(201);
  });

  it("stops at the plate's cap and at the day's budget", async () => {
    const capped = setup({ plateCap: 2 });
    await capped.post("hess", 1);
    await capped.post("hess", 2);
    expect((await capped.post("hess", 3)).status).toBe(409);

    const budgeted = setup({ dailyBudget: 2 });
    await budgeted.post("hess", 1, { ip: "198.51.100.1" });
    await budgeted.post("hess", 2, { ip: "198.51.100.2" });
    expect((await budgeted.post("hess", 3, { ip: "198.51.100.3" })).status).toBe(429);
    budgeted.advance(24 * 3600_000);
    expect((await budgeted.post("hess", 4, { ip: "198.51.100.4" })).status).toBe(201);
  });

  it("answers a repeat of the same pinch with the mark it already has, and stores nothing new", async () => {
    const { call, store } = setup();
    const body = { u: 0.4217, v: 0.6031, kind: 2, emblem: 3, colour: 4, device: device(1) };
    const first = await call("POST", "/api/plates/hess/marks", body);
    const again = await call("POST", "/api/plates/hess/marks", body);
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.body.mark).toEqual(first.body.mark);
    expect(store.docs.get("marks/dev/hess.json")!.doc.marks).toHaveLength(1);
    // The same point from another reader, or another glyph from the same one, is a new mark.
    expect((await call("POST", "/api/plates/hess/marks", { ...body, device: device(2) })).status).toBe(201);
    expect((await call("POST", "/api/plates/hess/marks", { ...body, kind: 5 })).status).toBe(201);
  });

  it("answers a repeat before the limits, so a retried mark is never a second mark", async () => {
    const { post, call, store, advance } = setup();
    const body = { u: 0.4217, v: 0.6031, kind: 2, emblem: 3, colour: 4, device: device(1) };
    const first = await call("POST", "/api/plates/hess/marks", body);
    expect(first.status).toBe(201);
    for (let n = 0; n < 9; n++) expect((await post("hess", n + 10)).status).toBe(201); // the address's ten for the minute
    expect((await post("hess", 99)).status).toBe(429);
    const again = await call("POST", "/api/plates/hess/marks", body);
    expect(again.status).toBe(200);
    expect(again.body.mark).toEqual(first.body.mark);
    expect(store.docs.get("marks/dev/hess.json")!.doc.marks).toHaveLength(10);
    advance(61_000);
    const after = await call("POST", "/api/plates/hess/marks", body);
    expect(after.status).toBe(200);
    expect(store.docs.get("marks/dev/hess.json")!.doc.marks).toHaveLength(10);
  });

  it("tries again when another write got in first, and gives up cleanly if it keeps happening", async () => {
    const { post, store } = setup();
    store.conflictsToInject = 2;
    expect((await post("hess", 1)).status).toBe(201);
    store.conflictsToInject = 99;
    expect((await post("hess", 2)).status).toBe(503);
  });

  it("keeps circles apart", async () => {
    const dev = setup();
    await dev.post("hess", 1);
    expect([...dev.store.docs.keys()]).toEqual(["marks/dev/hess.json"]);
    const competition = setup({ circle: "competition" });
    await competition.post("hess", 1);
    expect([...competition.store.docs.keys()]).toEqual(["marks/competition/hess.json"]);
  });

  it("stores a hash of the device, never the device itself", async () => {
    const { post, store } = setup();
    await post("hess", 1);
    expect(JSON.stringify([...store.docs.values()])).not.toContain(device(1));
  });
});

describe("marks service: reading", () => {
  it("counts marks and readers, and the marks since a given time", async () => {
    const { post, call, advance } = setup();
    await post("hess", 1);
    await call("POST", "/api/plates/hess/marks", { u: 0.8, v: 0.2, kind: 1, emblem: 1, colour: 1, device: device(1) }); // the same reader, another spot
    advance(120_000);
    await post("hess", 2);
    const all = await call("GET", "/api/plates/hess/count");
    expect(all.body).toEqual({ marks: 3, readers: 2, newSince: 3 });
    const since = await call("GET", "/api/plates/hess/count?since=2026-11-15T12:01:00.000Z");
    expect(since.body).toEqual({ marks: 3, readers: 2, newSince: 1 });
  });

  it("answers an empty plate with zeros, and a bad since date with 400", async () => {
    const { call } = setup();
    expect((await call("GET", "/api/plates/hess/count")).body).toEqual({ marks: 0, readers: 0, newSince: 0 });
    expect((await call("GET", "/api/plates/hess/count?since=yesterday")).status).toBe(400);
  });

  it("lists marks newest first, at most 200, with no device in them", async () => {
    const { post, call, advance } = setup({ plateCap: 5000, dailyBudget: 5000 });
    for (let n = 0; n < 205; n++) {
      await post("hess", n, { ip: `198.51.${Math.floor(n / 9)}.${n % 9}` });
      advance(1000);
    }
    const res = await call("GET", "/api/plates/hess/marks");
    expect(res.body.marks.length).toBe(200);
    expect(res.body.marks[0].id).toBe("hess.id205");
    expect(Object.keys(res.body.marks[0]).sort()).toEqual(["colour", "createdAt", "emblem", "id", "kind", "likes", "own", "plate", "u", "v"]);
  });

  it("flags only the asking device's marks as its own, and none without a device", async () => {
    const { post, call } = setup();
    await post("hess", 1);
    await post("hess", 2);
    const res = await call("GET", `/api/plates/hess/marks?device=${device(1)}`);
    expect(res.body.marks.map((m: { own: boolean }) => m.own).sort()).toEqual([false, true]);
    const anonymous = await call("GET", "/api/plates/hess/marks");
    expect(anonymous.body.marks.every((m: { own: boolean }) => m.own === false)).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/3f2b6c1e/);
  });

  it("answers 404 to paths and methods it does not serve", async () => {
    const { call } = setup();
    expect((await call("GET", "/api/plates/hess/secrets")).status).toBe(404);
    expect((await call("DELETE", "/api/plates/hess/marks")).status).toBe(405);
  });
});

describe("marks service: likes", () => {
  it("counts one like per device", async () => {
    const { post, call } = setup();
    const { body } = await post("hess", 1);
    const like = (n: number) => call("POST", `/api/marks/${body.mark.id}/like`, { device: device(n) });
    expect((await like(2)).body).toEqual({ likes: 1 });
    expect((await like(2)).body).toEqual({ likes: 1 });
    expect((await like(3)).body).toEqual({ likes: 2 });
    expect((await call("POST", "/api/marks/hess.nope/like", { device: device(2) })).status).toBe(404);
  });

  it("answers a repeat of a like before the limits too", async () => {
    const { post, call } = setup();
    const { body } = await post("hess", 1);
    const like = () => call("POST", `/api/marks/${body.mark.id}/like`, { device: device(2) });
    expect((await like()).body).toEqual({ likes: 1 });
    for (let n = 0; n < 8; n++) expect((await post("hess", n + 10)).status).toBe(201); // ten writes for the minute
    expect((await post("hess", 99)).status).toBe(429);
    const again = await like();
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ likes: 1 });
  });

  it("lets likes use only half the day's budget, so marks are never starved by them", async () => {
    const { call, post } = setup({ dailyBudget: 6 });
    const id = (await post("hess", 1)).body.mark.id;                      // write 1
    const like = (n: number) => call("POST", `/api/marks/${id}/like`, { device: device(100 + n) }, { ip: `198.51.100.${n}` });
    expect((await like(1)).status).toBe(200);                              // write 2
    expect((await like(2)).status).toBe(200);                              // write 3: half the budget is used
    expect((await like(3)).status).toBe(429);
    expect((await post("hess", 2, { ip: "198.51.100.50" })).status).toBe(201);   // marks still go through
    expect((await post("hess", 3, { ip: "198.51.100.51" })).status).toBe(201);
    expect((await post("hess", 4, { ip: "198.51.100.52" })).status).toBe(201);   // write 6: the budget is spent
    expect((await post("hess", 5, { ip: "198.51.100.53" })).status).toBe(429);
  });

  it("does not exist when likes are switched off", async () => {
    const { post, call } = setup({ likes: false });
    const { body } = await post("hess", 1);
    expect((await call("POST", `/api/marks/${body.mark.id}/like`, { device: device(2) })).status).toBe(404);
  });
});

describe("resolveCircle", () => {
  it("is dev when nothing is set", () => {
    expect(resolveCircle({})).toBe("dev");
  });
  it("is competition in production", () => {
    expect(resolveCircle({ VERCEL_ENV: "production" })).toBe("competition");
    expect(resolveCircle({ VERCEL_ENV: "production", MARKS_CIRCLE: "competition" })).toBe("competition");
  });
  it("never lets anything but production into competition", () => {
    expect(resolveCircle({ VERCEL_ENV: "preview", MARKS_CIRCLE: "competition" })).toBe("dev");
    expect(resolveCircle({ MARKS_CIRCLE: "competition" })).toBe("dev");
    expect(resolveCircle({ VERCEL_ENV: "development", MARKS_CIRCLE: "competition" })).toBe("dev");
  });
  it("takes another named circle anywhere", () => {
    expect(resolveCircle({ VERCEL_ENV: "preview", MARKS_CIRCLE: "rehearsal" })).toBe("rehearsal");
    expect(resolveCircle({ VERCEL_ENV: "production", MARKS_CIRCLE: "rehearsal" })).toBe("rehearsal");
  });
  it("ignores a circle name that could not be a storage path", () => {
    expect(resolveCircle({ VERCEL_ENV: "preview", MARKS_CIRCLE: "../competition" })).toBe("dev");
    expect(resolveCircle({ VERCEL_ENV: "production", MARKS_CIRCLE: "a/b" })).toBe("competition");
  });
});
