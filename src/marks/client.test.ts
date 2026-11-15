import { describe, expect, it } from "vitest";
import { MarksClient } from "./client.js";
import type { Mark } from "./model.js";
import { LocalStore } from "./storage.js";

/** A stand-in for window.localStorage. */
function fakeStorage(broken = false): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => { if (broken) throw new Error("denied"); return data.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (broken) throw new Error("full"); data.set(k, v); },
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    length: 0,
  };
}

const serverMark = (id: string, minutesAgo = 1): Mark => ({ id, plate: "hess", u: 0.4, v: 0.4, kind: 1, emblem: 2, colour: 3, likes: 0, createdAt: new Date(Date.now() - minutesAgo * 60000).toISOString() });
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const SNAPSHOT = { plates: { hess: { count: { marks: 9, readers: 4 }, marks: [serverMark("hess.snap")] } } };

type Route = (url: string, init?: RequestInit) => Response | Promise<Response> | "hang";
function client(route: Route, storage = fakeStorage()) {
  const calls: string[] = [];
  const fetcher = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(`${init?.method ?? "GET"} ${url}`);
    const answer = route(url, init);
    if (answer === "hang") {
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    }
    return Promise.resolve(answer);
  }) as typeof fetch;
  const store = new LocalStore(storage);
  return { marks: new MarksClient(store, fetcher, { timeoutMs: 30 }), store, calls };
}

describe("LocalStore", () => {
  it("makes a device id and a bookplate once, and keeps them", () => {
    const storage = fakeStorage();
    const first = new LocalStore(storage);
    const again = new LocalStore(storage);
    expect(first.device).toMatch(/^[0-9a-f-]{36}$/);
    expect(again.device).toBe(first.device);
    expect(again.bookplate).toEqual(first.bookplate);
    expect(first.bookplate.emblem).toBeGreaterThanOrEqual(0);
    expect(first.bookplate.emblem).toBeLessThan(12);
    expect(first.bookplate.colour).toBeLessThan(6);
  });

  it("never throws when storage is refused, and still works for the visit", () => {
    const store = new LocalStore(fakeStorage(true));
    expect(store.device).toMatch(/^[0-9a-f-]{36}$/);
    store.addOwn(serverMark("hess.1"));
    expect(store.ownMarks("hess").map((m) => m.id)).toEqual(["hess.1"]);
  });

  it("starts fresh when what was saved is not readable", () => {
    const storage = fakeStorage();
    storage.setItem("borodino-plate", "{not json");
    expect(new LocalStore(storage).ownMarks("hess")).toEqual([]);
  });
});

describe("MarksClient", () => {
  it("asks only for the count, with the time of the last visit", async () => {
    const { marks, store, calls } = client(() => json({ marks: 5, readers: 3, newSince: 2 }));
    store.setLastSeen("hess", "2026-11-15T10:00:00.000Z");
    const count = await marks.count("hess");
    expect(count).toEqual({ marks: 5, readers: 3, fresh: 2, source: "service" });
    expect(calls).toEqual(["GET ./api/plates/hess/count?since=2026-11-15T10%3A00%3A00.000Z"]);
  });

  it("leaves the reader's own marks out of the count of new ones", async () => {
    const { marks, store } = client(() => json({ marks: 5, readers: 3, newSince: 2 }));
    store.setLastSeen("hess", new Date(Date.now() - 3600_000).toISOString());
    store.addOwn(serverMark("hess.mine", 5));
    expect((await marks.count("hess")).fresh).toBe(1);
  });

  it("falls back to the snapshot when the service takes too long", async () => {
    const { marks } = client((url) => (url.includes("snapshot") ? json(SNAPSHOT) : "hang"));
    const started = Date.now();
    const count = await marks.count("hess");
    expect(count).toMatchObject({ marks: 9, readers: 4, source: "snapshot" });
    expect(Date.now() - started).toBeLessThan(500);
  });

  it("falls back to the snapshot plus the reader's own marks when the service fails", async () => {
    const { marks, store } = client((url) => (url.includes("snapshot") ? json(SNAPSHOT) : json({ error: "down" }, 500)));
    store.addOwn(serverMark("hess.mine"));
    const list = await marks.list("hess");
    expect(list.source).toBe("snapshot");
    expect(list.marks.map((m) => m.id).sort()).toEqual(["hess.mine", "hess.snap"]);
  });

  it("shows the reader's own marks alone when there is no service and no snapshot", async () => {
    const { marks, store } = client(() => json({}, 404));
    store.addOwn(serverMark("hess.mine"));
    const list = await marks.list("hess");
    expect(list).toMatchObject({ source: "none" });
    expect(list.marks.map((m) => m.id)).toEqual(["hess.mine"]);
    expect(await marks.count("hess")).toMatchObject({ source: "none" });
  });

  it("keeps a posted mark on the device with the id the server gave it", async () => {
    const { marks, store, calls } = client((_url, init) => json({ mark: { ...serverMark("hess.id7"), ...JSON.parse(String(init?.body)), device: undefined } }, 201));
    const placed = await marks.post("hess", { u: 0.2, v: 0.3, kind: 4 });
    expect(placed.id).toBe("hess.id7");
    expect(store.ownMarks("hess").map((m) => m.id)).toEqual(["hess.id7"]);
    expect(JSON.parse(JSON.stringify(calls))).toEqual(["POST ./api/plates/hess/marks"]);
  });

  it("keeps a mark on the device when the post fails, and tries it once more at the next launch", async () => {
    const storage = fakeStorage();
    const first = client(() => json({ error: "down" }, 500), storage);
    const placed = await first.marks.post("hess", { u: 0.2, v: 0.3, kind: 4 });
    expect(placed.id).toMatch(/^local\./);
    expect(first.store.ownMarks("hess").length).toBe(1);

    const second = client(() => json({ mark: serverMark("hess.id9") }, 201), storage);
    await second.marks.retryPending();
    expect(second.store.ownMarks("hess").map((m) => m.id)).toEqual(["hess.id9"]);
    await second.marks.retryPending();
    expect(second.calls.filter((c) => c.startsWith("POST")).length).toBe(1);
  });

  it("gives up on a held mark after one more failure, but keeps showing it to its owner", async () => {
    const storage = fakeStorage();
    await client(() => json({}, 500), storage).marks.post("hess", { u: 0.2, v: 0.3, kind: 4 });
    const second = client(() => json({}, 500), storage);
    await second.marks.retryPending();
    const third = client(() => json({ mark: serverMark("hess.late") }, 201), storage);
    await third.marks.retryPending();
    expect(third.calls.filter((c) => c.startsWith("POST")).length).toBe(0);
    expect(third.store.ownMarks("hess").length).toBe(1);
  });

  it("does not keep a mark the service refuses outright", async () => {
    const { marks, store } = client(() => json({ error: "This reader has already left three marks in this plate." }, 409));
    await expect(marks.post("hess", { u: 0.2, v: 0.3, kind: 4 })).rejects.toThrow(/409/);
    expect(store.ownMarks("hess")).toEqual([]);
    expect(store.pending).toEqual([]);
  });

  it("keeps a mark the service turned away only for now", async () => {
    const { marks, store } = client(() => json({ error: "Too many marks from this address. Wait a minute." }, 429));
    const mark = await marks.post("hess", { u: 0.2, v: 0.3, kind: 4 });
    expect(mark.id).toMatch(/^local\./);
    expect(store.pending).toHaveLength(1);
  });

  it("does not take a mark the service never saw off the count of new ones", async () => {
    const { marks, store } = client(() => json({ marks: 5, readers: 3, newSince: 2 }));
    store.setLastSeen("hess", "2026-11-15T10:00:00.000Z");
    store.addOwn({ ...serverMark("local.abc"), createdAt: "2026-11-15T11:00:00.000Z" });
    expect((await marks.count("hess")).fresh).toBe(2);
  });

  it("shows the service's copy of the reader's own mark, with the likes it has gathered", async () => {
    const { marks, store } = client(() => json({ marks: [{ ...serverMark("hess.mine"), likes: 4 }] }));
    store.addOwn(serverMark("hess.mine"));
    const listed = await marks.list("hess");
    expect(listed.marks).toHaveLength(1);
    expect(listed.marks[0].likes).toBe(4);
  });

  it("includes a mark the reader left while the list was on its way", async () => {
    let release: (r: Response) => void = () => {};
    const { marks, store } = client(() => new Promise<Response>((resolve) => { release = resolve; }));
    const listing = marks.list("hess");
    store.addOwn(serverMark("hess.justLeft"));
    release(json({ marks: [serverMark("hess.other")] }));
    expect((await listing).marks.map((m) => m.id).sort()).toEqual(["hess.justLeft", "hess.other"]);
  });

  it("never reports fewer marks than this device itself holds, so the page cannot say nobody has marked a plate this reader has", async () => {
    const { marks, store } = client(() => json({ marks: 0, readers: 0, newSince: 0 }));
    store.addOwn(serverMark("local.abc"));
    expect(await marks.count("hess")).toMatchObject({ marks: 1, readers: 1, source: "service" });
  });

  it("does not count a mark twice when the service stored it but its answer was lost", async () => {
    // The post timed out, so the device kept a local copy; the service had stored it all the same.
    const { marks, store } = client(() => json({ marks: 1, readers: 1, newSince: 0 }));
    store.addOwn(serverMark("local.lostAnswer"));
    expect(await marks.count("hess")).toMatchObject({ marks: 1, readers: 1 });
  });

  it("leaves alone a count that already covers this device's marks", async () => {
    const { marks, store } = client(() => json({ marks: 4, readers: 2, newSince: 0 }));
    store.addOwn(serverMark("hess.sent"));
    store.addOwn(serverMark("local.held"));
    expect(await marks.count("hess")).toMatchObject({ marks: 4, readers: 2 });
  });

  it("treats a snapshot's count the same way", async () => {
    const { marks, store } = client((url) => (url.includes("marks-snapshot") ? json(SNAPSHOT) : json({}, 500)));
    store.addOwn(serverMark("local.held"));
    expect(await marks.count("hess")).toMatchObject({ marks: 9, readers: 4, source: "snapshot" });
  });

  it("still knows what this device holds when neither the service nor a snapshot can be had", async () => {
    const { marks, store } = client(() => json({}, 500));
    store.addOwn(serverMark("local.one"));
    store.addOwn(serverMark("local.two"));
    expect(await marks.count("hess")).toEqual({ marks: 2, readers: 1, fresh: 0, source: "none" });
  });

  it("refuses a fourth mark on a plate without asking the service", async () => {
    const { marks, calls } = client(() => json({ mark: serverMark(`hess.${Math.random()}`) }, 201));
    for (let i = 0; i < 3; i++) await marks.post("hess", { u: 0.1 * i, v: 0.3, kind: 1 });
    expect(marks.canMark("hess")).toBe(false);
    await expect(marks.post("hess", { u: 0.5, v: 0.5, kind: 1 })).rejects.toThrow(/three/);
    expect(calls.length).toBe(3);
  });

  it("keeps one slot when a repeat post comes back with the mark already stored", async () => {
    const stored = serverMark("hess.id7");
    const { marks, store } = client(() => json({ mark: stored }, 200));
    await marks.post("hess", { u: 0.2, v: 0.3, kind: 4 });
    // The service answers a same-device, same-point, same-kind repeat with the mark it already stored.
    const again = await marks.post("hess", { u: 0.2, v: 0.3, kind: 4 });
    expect(again.id).toBe("hess.id7");
    expect(store.ownMarks("hess").map((m) => m.id)).toEqual(["hess.id7"]);
    expect(marks.canMark("hess")).toBe(true);
  });

  it("shows one copy when a timed-out post turns out to have reached the service", async () => {
    let committed: Mark | null = null;
    const { marks, store } = client((url) => {
      if (url.includes("snapshot")) return "hang";
      if (committed) return json({ marks: [committed] });
      return "hang";
    });
    // The post times out, so the device keeps a local.* copy — but the mark had
    // in fact committed under a server id, and the service says it is this device's.
    const placed = await marks.post("hess", { u: 0.2, v: 0.3, kind: 4 });
    const localId = placed.id;
    committed = { ...placed, id: "hess.9", own: true };
    const list = await marks.list("hess");
    expect(list.marks.map((m) => m.id)).toEqual(["hess.9"]);
    // The device learns the real id: the visible mark keeps its owner status
    // and the held retry is let go.
    expect(store.ownMarks("hess").map((m) => m.id)).toEqual(["hess.9"]);
    expect(store.pending).toEqual([]);
    expect(store.ownMarks("hess")[0].id).not.toBe(localId);
  });

  it("keeps an unsent mark that another reader's identical mark does not own", async () => {
    const { marks, store } = client((url, init) => {
      if (init?.method === "POST") return json({ error: "down" }, 500);
      if (url.includes("snapshot")) return "hang";
      return json({ marks: [{ ...serverMark("hess.other"), u: 0.2, v: 0.3, kind: 4, emblem: 0, colour: 0 }] });
    });
    // The post fails, leaving a local.* copy; the list brings back another
    // reader's mark at the same spot, same glyph, same bookplate — no `own`.
    store.setBookplate({ emblem: 0, colour: 0 });
    const placed = await marks.post("hess", { u: 0.2, v: 0.3, kind: 4 });
    expect(placed.id).toMatch(/^local\./);
    const list = await marks.list("hess");
    expect(list.marks.map((m) => m.id).sort()).toEqual(["hess.other", placed.id]);
    expect(store.pending.map((p) => p.localId)).toEqual([placed.id]);
  });

  it("stores the service mark once when a list reconciles it ahead of its own retry", async () => {
    const storage = fakeStorage();
    const { marks: first } = client(() => json({ error: "down" }, 500), storage);
    const placed = await first.post("hess", { u: 0.2, v: 0.3, kind: 4 });

    // Next launch: the held mark's retry goes out and its answer is held back
    // until a list has already reconciled the local.* to the service's copy.
    let releasePost: () => void = () => {};
    const second = client((url, init) => {
      if (init?.method === "POST") return new Promise<Response>((resolve) => { releasePost = () => resolve(json({ mark: { ...placed, id: "hess.9", own: true } }, 200)); });
      if (url.includes("snapshot")) return "hang";
      return json({ marks: [{ ...placed, id: "hess.9", own: true }] });
    }, storage);
    const retrying = second.marks.retryPending();
    await second.marks.list("hess");
    releasePost();
    await retrying;
    expect(second.store.ownMarks("hess").map((m) => m.id)).toEqual(["hess.9"]);
  });
});
