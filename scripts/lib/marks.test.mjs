import { describe, expect, it } from "vitest";
import { emptySnapshot, purgePlan, snapshotForBuild } from "./marks.mjs";

describe("purgePlan", () => {
  const TOKEN = { BLOB_READ_WRITE_TOKEN: "token" };

  it("asks which circle when none is named", () => {
    expect(purgePlan([], TOKEN)).toMatchObject({ ok: false });
  });

  it("clears a named circle in the deployed store when there is a token", () => {
    expect(purgePlan(["dev"], TOKEN)).toEqual({ ok: true, circle: "dev", store: "blob" });
  });

  it("clears this machine's dev store when asked to", () => {
    expect(purgePlan(["dev", "--local"], {})).toEqual({ ok: true, circle: "dev", store: "local" });
  });

  it("refuses the deployed store without a token, and says what to do", () => {
    const plan = purgePlan(["dev"], {});
    expect(plan.ok).toBe(false);
    expect(plan.message).toMatch(/--local|BLOB_READ_WRITE_TOKEN/);
  });

  it("refuses competition unless told twice", () => {
    const plan = purgePlan(["competition"], TOKEN);
    expect(plan.ok).toBe(false);
    expect(plan.message).toMatch(/--yes-delete-competition/);
    expect(purgePlan(["competition", "--local"], {}).ok).toBe(false);
    expect(purgePlan(["competition", "--yes-delete-competition"], TOKEN)).toEqual({ ok: true, circle: "competition", store: "blob" });
  });

  it("refuses a name that could reach outside the marks", () => {
    expect(purgePlan(["../competition", "--local"], {}).ok).toBe(false);
    expect(purgePlan(["dev/..", "--local"], {}).ok).toBe(false);
    expect(purgePlan(["", "--local"], {}).ok).toBe(false);
  });

  it("refuses a flag it does not know", () => {
    expect(purgePlan(["dev", "--force"], TOKEN).ok).toBe(false);
  });
});

describe("snapshotForBuild", () => {
  const mark = { id: "hess.1", plate: "hess", u: 0.5, v: 0.5, kind: 0, emblem: 1, colour: 2, createdAt: "2026-11-14T10:00:00.000Z", likes: 0 };
  const from = (circle) => ({ circle, generatedAt: "2026-11-14T12:00:00.000Z", plates: { hess: { count: { marks: 1, readers: 1 }, marks: [mark] } } });

  it("keeps a competition snapshot in a production build", () => {
    expect(snapshotForBuild(from("competition"), "production")).toEqual({ snapshot: from("competition"), emptied: false });
  });

  it("empties a snapshot from any other circle in a production build", () => {
    const out = snapshotForBuild(from("dev"), "production");
    expect(out.emptied).toBe(true);
    expect(out.snapshot.plates).toEqual({});
    expect(snapshotForBuild({ plates: from("dev").plates }, "production").emptied).toBe(true);
  });

  it("leaves any snapshot alone outside production", () => {
    expect(snapshotForBuild(from("dev"), "preview").emptied).toBe(false);
    expect(snapshotForBuild(from("dev"), undefined).emptied).toBe(false);
  });

  it("has nothing to empty when there are no plates", () => {
    expect(snapshotForBuild(emptySnapshot(), "production").emptied).toBe(false);
  });
});
