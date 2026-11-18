import { expect, it } from "vitest";
import { DemoSocialStore, DEMO_PROGRESS } from "./store.js";
import { ProgressStore } from "../experience/progress.js";
const memory = () => {
  const map = new Map<string, string>([
    ["borodino-plate-progress", "real-reader"],
    ["borodino-plate", "real-marks"],
  ]);
  return {
    map,
    storage: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
      removeItem: (k: string) => map.delete(k),
    } as unknown as Storage,
  };
};
const draft = { id: "one", plate: "hess", u: 0.823, v: 0.72, phrase: 1, observation: null };
it("derives counts from actor relationships and persists the You → Maya → You loop", () => {
  const { map, storage } = memory();
  const demo = new DemoSocialStore(storage);
  expect(demo.list("hess").map((m) => m.likes)).toEqual([["leo", "nia"], ["maya"], ["maya", "leo"], []]);
  const created = demo.share(draft)!;
  expect(demo.share(draft)).toBe(created);
  expect(created.likes).toEqual([]);
  demo.persona = "maya";
  demo.like(created.id, true);
  demo.like(created.id, true);
  expect(created.likes).toEqual(["maya"]);
  demo.like(created.id, false);
  expect(created.likes).toEqual([]);
  demo.like(created.id, true);
  demo.post(created.id, 2);
  demo.post(created.id, 2);
  demo.post(created.id, 1);
  const next = new DemoSocialStore(storage);
  expect(next.persona).toBe("you");
  expect(next.own("hess")).toEqual([
    expect.objectContaining({ id: "one", u: 0.823, v: 0.72, actor: "you", likes: ["maya"], replies: { maya: 1 } }),
  ]);
  const progress = new ProgressStore(storage, DEMO_PROGRESS);
  progress.clear();
  expect(new DemoSocialStore(storage).own("hess")).toHaveLength(1);
  demo.reset();
  expect(map.get("borodino-plate-progress")).toBe("real-reader");
  expect(map.get("borodino-plate")).toBe("real-marks");
  expect(new DemoSocialStore(storage).own("hess")).toEqual([]);
});
it("enforces the cap per plate and actor and rejects invalid choices and coordinates", () => {
  const demo = new DemoSocialStore(null);
  for (const u of [-1, 1.1, Infinity, NaN]) expect(demo.share({ ...draft, u })).toBeUndefined();
  expect(demo.share({ ...draft, phrase: 7 })).toBeUndefined();
  for (const id of ["one", "two", "three"]) demo.share({ ...draft, id });
  expect(demo.share({ ...draft, id: "four" })).toBeUndefined();
  expect(demo.status).toBe("Saved for this visit.");
  demo.persona = "maya";
  expect(demo.share({ ...draft, id: "four" })).toBeDefined();
});
it("recovers from corrupt versions, actor IDs and refused storage", () => {
  for (const raw of ['{"version":2}', JSON.stringify({ version: 1, marks: [{ ...draft, actor: "stranger" }] })]) {
    const { storage } = memory();
    storage.setItem("borodino-social-demo-v1", raw);
    const demo = new DemoSocialStore(storage);
    expect(demo.status).toContain("Reset demo activity");
    expect(demo.canReset).toBe(true);
    demo.reset();
    expect(new DemoSocialStore(storage).list("hess")).toHaveLength(4);
  }
  const demo = new DemoSocialStore({
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  } as unknown as Storage);
  expect(demo.share(draft)?.u).toEqual(draft.u);
  expect(demo.status).toBe("Saved for this visit.");
});

it("adds Leo’s second place once to a PR #11 visit and retains its existing marks and reactions", () => {
  const { storage } = memory();
  const original = new DemoSocialStore(storage);
  original.share(draft);
  original.like("hess-maya", true);
  original.post("hess-leo", 2);
  const previous = original.list("hess").filter((m) => m.id !== "leo-ridge");
  storage.setItem("borodino-social-demo-v1", JSON.stringify({ version: 1, marks: previous }));
  const updated = new DemoSocialStore(storage);
  expect(updated.list("hess").filter((m) => m.id !== "leo-ridge")).toEqual(previous);
  expect(updated.list("hess").filter((m) => m.actor === "leo")).toHaveLength(2);
  expect(new DemoSocialStore(storage).list("hess")).toEqual(updated.list("hess"));
});

it("offers reset only while it can change the saved activity", () => {
  const { storage } = memory();
  const demo = new DemoSocialStore(storage);
  expect(demo.canReset).toBe(false);
  demo.like("hess-maya", true);
  expect(new DemoSocialStore(storage).canReset).toBe(true);
  demo.like("hess-maya", false);
  expect(demo.canReset).toBe(false);
  demo.post("hess-maya", 1);
  expect(demo.canReset).toBe(true);
  demo.reset();
  expect(new DemoSocialStore(storage).canReset).toBe(false);
});
