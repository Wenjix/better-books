import { describe, expect, it } from "vitest";
import { readDebugOptions } from "./debugOptions.js";

/** What a URL asks for: the options with every switch that is off, and the empty fault list, left out. */
function asked(search: string): Record<string, unknown> {
  const { fail, ...rest } = readDebugOptions(search);
  const on = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== false && value !== undefined));
  return fail.size > 0 ? { ...on, fail: [...fail] } : on;
}

describe("readDebugOptions", () => {
  it("asks for nothing when the URL has no parameters", () => {
    expect(asked("")).toEqual({});
  });

  it("reads a plate id", () => {
    expect(readDebugOptions("?plate=test").plate).toBe("test");
  });

  it("ignores a plate id that could reach outside the plates folder", () => {
    expect(readDebugOptions("?plate=../secrets").plate).toBeUndefined();
    expect(readDebugOptions("?plate=a/b").plate).toBeUndefined();
    expect(readDebugOptions("?plate=").plate).toBeUndefined();
  });

  it("reads a state, and ignores one that does not exist", () => {
    expect(readDebugOptions("?state=inside").state).toBe("inside");
    expect(readDebugOptions("?state=flying").state).toBeUndefined();
  });

  it("reads how far open the relief should be, which implies the inside state", () => {
    expect(asked("?open=0.5")).toEqual({ state: "inside", open: 0.5 });
  });

  it("keeps the open amount between 0 and 1, and ignores one that is not a number", () => {
    expect(readDebugOptions("?open=7").open).toBe(1);
    expect(readDebugOptions("?open=-2").open).toBe(0);
    expect(asked("?open=wide")).toEqual({});
  });

  it("lets an explicit state stand alongside an open amount", () => {
    expect(asked("?state=plate&open=0.3")).toEqual({ state: "plate", open: 0.3 });
  });

  it("shows the panel when asked", () => {
    expect(readDebugOptions("?debug").panel).toBe(true);
    expect(asked("?plate=test&debug=1")).toEqual({ panel: true, plate: "test" });
  });
});

describe("fault flags", () => {
  it("are all off unless asked for", () => {
    expect([...readDebugOptions("").fail]).toEqual([]);
  });
  it("reads one, or several separated by commas", () => {
    expect([...readDebugOptions("?fail=depth").fail]).toEqual(["depth"]);
    expect([...readDebugOptions("?fail=image,marks").fail].sort()).toEqual(["image", "marks"]);
  });
  it("ignores a fault it does not know", () => {
    expect([...readDebugOptions("?fail=everything,audio").fail]).toEqual(["audio"]);
  });
});

describe("panel and mode switches", () => {
  it("shows no panel and no frame rate by default", () => {
    expect(readDebugOptions("")).toMatchObject({ panel: false, stats: false, desktop: false });
  });
  it("reads ?debug=1, ?stats=1 and ?mode=desktop", () => {
    expect(readDebugOptions("?debug=1").panel).toBe(true);
    expect(readDebugOptions("?stats=1").stats).toBe(true);
    expect(readDebugOptions("?mode=desktop").desktop).toBe(true);
  });
  it("treats =0 as off", () => {
    expect(readDebugOptions("?debug=0").panel).toBe(false);
    expect(readDebugOptions("?stats=0").stats).toBe(false);
  });

  it("starts in the walk-in, and can keep the clip going round, to judge it", () => {
    expect(readDebugOptions("?state=walkin").state).toBe("walkin");
    expect(readDebugOptions("?state=walkin&loop=1").loop).toBe(true);
    expect(readDebugOptions("?state=walkin").loop).toBe(false);
    expect(readDebugOptions("?state=walkin&loop=0").loop).toBe(false);
  });

  it("offers the walk-in for this visit with ?walkin=1, whatever the build's own switch says", () => {
    expect(readDebugOptions("").walkin).toBe(false);
    expect(readDebugOptions("?walkin=1").walkin).toBe(true);
    expect(readDebugOptions("?walkin=0").walkin).toBe(false);
  });

  it("can make the walk-in's clip fail", () => {
    expect([...readDebugOptions("?fail=walkin,depth").fail]).toEqual(["walkin", "depth"]);
  });
});
