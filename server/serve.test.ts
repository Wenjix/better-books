import { describe, expect, it } from "vitest";
import type { MarksStore, PlateDoc } from "../src/marks/service.js";
import { serve } from "./serve.js";

const DEVICE = "3f2b6c1e-9a47-4d0b-8c55-1e2f3a4b5c6d";
const SITE = "https://plate.example";

function memoryStore(): MarksStore & { docs: Map<string, string> } {
  const docs = new Map<string, string>();
  let version = 0;
  const etags = new Map<string, string>();
  return {
    docs,
    async read(key) {
      const raw = docs.get(key);
      return raw ? { doc: JSON.parse(raw) as PlateDoc, etag: etags.get(key)! } : { doc: null, etag: null };
    },
    async write(key, doc, etag) {
      if ((etags.get(key) ?? null) !== etag) return false;
      docs.set(key, JSON.stringify(doc));
      etags.set(key, `v${++version}`);
      return true;
    },
  };
}

const ENV = { MARKS_SALT: "pepper", VERCEL_ENV: "preview" };
const post = (path: string, body: unknown, headers: Record<string, string> = {}): Request =>
  new Request(SITE + path, {
    method: "POST",
    headers: { origin: SITE, "content-type": "application/json", "x-real-ip": "203.0.113.9", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const MARK = { u: 0.3, v: 0.4, kind: 2, emblem: 5, colour: 1, device: DEVICE };

describe("serve", () => {
  it("stores a mark in the dev circle on a preview, and reads it back without the device", async () => {
    const store = memoryStore();
    const options = { store, plates: ["hess"], env: ENV };
    const made = await serve(post("/api/plates/hess/marks", MARK), options);
    expect(made.status).toBe(201);
    expect([...store.docs.keys()]).toEqual(["marks/dev/hess.json"]);

    const listed = await serve(new Request(`${SITE}/api/plates/hess/marks`), options);
    const text = await listed.text();
    expect(JSON.parse(text).marks).toHaveLength(1);
    expect(text).not.toContain(DEVICE);
    expect(listed.headers.get("cache-control")).toBe("no-store");
    expect(listed.headers.get("x-marks-circle")).toBe("dev");
    expect(listed.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("uses the competition circle only in production", async () => {
    const store = memoryStore();
    await serve(post("/api/plates/hess/marks", MARK), { store, plates: ["hess"], env: { MARKS_SALT: "pepper", VERCEL_ENV: "production" } });
    expect([...store.docs.keys()]).toEqual(["marks/competition/hess.json"]);

    const preview = memoryStore();
    await serve(post("/api/plates/hess/marks", MARK), { store: preview, plates: ["hess"], env: { ...ENV, MARKS_CIRCLE: "competition" } });
    expect([...preview.docs.keys()]).toEqual(["marks/dev/hess.json"]);
  });

  it("never keeps the device id or the address as they were sent", async () => {
    const store = memoryStore();
    await serve(post("/api/plates/hess/marks", MARK), { store, plates: ["hess"], env: ENV });
    const kept = [...store.docs.values()].join("");
    expect(kept).not.toContain(DEVICE);
    expect(kept).not.toContain("203.0.113.9");
  });

  it("refuses a request from another site", async () => {
    const options = { store: memoryStore(), plates: ["hess"], env: ENV };
    const read = await serve(new Request(`${SITE}/api/plates/hess/count`, { headers: { "sec-fetch-site": "cross-site" } }), options);
    expect(read.status).toBe(403);
    const write = await serve(post("/api/plates/hess/marks", MARK, { origin: "https://elsewhere.example" }), options);
    expect(write.status).toBe(403);
  });

  it("refuses a body that declares itself over 1 KB without reading it", async () => {
    const options = { store: memoryStore(), plates: ["hess"], env: ENV };
    const big = await serve(post("/api/plates/hess/marks", MARK, { "content-length": "5000" }), options);
    expect(big.status).toBe(413);
  });

  it("answers 503 when no salt is set, and when the store fails", async () => {
    const unset = await serve(new Request(`${SITE}/api/plates/hess/count`), { store: memoryStore(), plates: ["hess"], env: {} });
    expect(unset.status).toBe(503);
    const broken: MarksStore = { read: () => Promise.reject(new Error("down")), write: () => Promise.resolve(false) };
    const failed = await serve(new Request(`${SITE}/api/plates/hess/count`), { store: broken, plates: ["hess"], env: ENV });
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain("down");
  });

  it("limits an address to ten writes a minute", async () => {
    const options = { store: memoryStore(), plates: ["hess"], env: { ...ENV, MARKS_DAILY_BUDGET: "100" } };
    const statuses: number[] = [];
    for (let n = 0; n < 12; n++) {
      const device = DEVICE.slice(0, -2) + n.toString(16).padStart(2, "0");
      statuses.push((await serve(post("/api/plates/hess/marks", { ...MARK, device }), options)).status);
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(201));
    expect(statuses.slice(10)).toEqual([429, 429]);
  });
});
