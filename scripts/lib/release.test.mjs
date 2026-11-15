import { describe, expect, it } from "vitest";
import { isLocked, setLock } from "./release.mjs";

const BASE = { $schema: "https://openapi.vercel.sh/vercel.json", functions: { "api/**/*.ts": { maxDuration: 10 } } };

describe("setLock", () => {
  it("stops one branch from deploying, and leaves the rest of the file alone", () => {
    const locked = setLock(BASE, "master", true);
    expect(locked).toEqual({ ...BASE, git: { deploymentEnabled: { master: false } } });
    expect(BASE).not.toHaveProperty("git");
  });

  it("keeps other branches' settings", () => {
    const start = { ...BASE, git: { deploymentEnabled: { "internal-*": false } } };
    expect(setLock(start, "master", true).git.deploymentEnabled).toEqual({ "internal-*": false, master: false });
  });

  it("unlocks by taking the entry away, and tidies up what it leaves empty", () => {
    expect(setLock(setLock(BASE, "master", true), "master", false)).toEqual(BASE);
    const start = { ...BASE, git: { deploymentEnabled: { "internal-*": false, master: false } } };
    expect(setLock(start, "master", false).git.deploymentEnabled).toEqual({ "internal-*": false });
  });

  it("is a no-op when asked for what is already so", () => {
    const locked = setLock(BASE, "master", true);
    expect(setLock(locked, "master", true)).toEqual(locked);
    expect(setLock(BASE, "master", false)).toEqual(BASE);
  });

  it("refuses to guess when every deployment is already switched off outright", () => {
    expect(() => setLock({ ...BASE, git: { deploymentEnabled: false } }, "master", false)).toThrow(/deploymentEnabled is false for every branch/);
  });
});

describe("isLocked", () => {
  it("says whether pushes to a branch deploy", () => {
    expect(isLocked(BASE, "master")).toBe(false);
    expect(isLocked(setLock(BASE, "master", true), "master")).toBe(true);
    expect(isLocked({ git: { deploymentEnabled: false } }, "master")).toBe(true);
    expect(isLocked({ git: { deploymentEnabled: { master: true } } }, "master")).toBe(false);
  });
});
