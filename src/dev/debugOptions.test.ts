import { describe, expect, it } from "vitest";
import { readDebugOptions } from "./debugOptions.js";

describe("readDebugOptions", () => {
  it("asks for nothing when the URL has no parameters", () => {
    expect(readDebugOptions("")).toEqual({ panel: false });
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
    expect(readDebugOptions("?open=0.5")).toEqual({ panel: false, state: "inside", open: 0.5 });
  });

  it("keeps the open amount between 0 and 1, and ignores one that is not a number", () => {
    expect(readDebugOptions("?open=7").open).toBe(1);
    expect(readDebugOptions("?open=-2").open).toBe(0);
    expect(readDebugOptions("?open=wide")).toEqual({ panel: false });
  });

  it("lets an explicit state stand alongside an open amount", () => {
    expect(readDebugOptions("?state=plate&open=0.3")).toEqual({ panel: false, state: "plate", open: 0.3 });
  });

  it("shows the panel when asked", () => {
    expect(readDebugOptions("?debug").panel).toBe(true);
    expect(readDebugOptions("?plate=test&debug=1")).toEqual({ panel: true, plate: "test" });
  });
});
