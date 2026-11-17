import { describe, expect, it } from "vitest";
import { TUNABLES, readTunables } from "./tunables.js";

describe("readTunables", () => {
  it("asks for nothing when the URL names no tunable", () => {
    expect(readTunables("?plate=test&state=inside", TUNABLES)).toEqual({ values: {}, refused: [] });
  });

  it("reads numbers by the tunable's own name", () => {
    expect(readTunables("?near=2.1&far=12&coverageDeg=96&openSeconds=3", TUNABLES).values).toEqual({ near: 2.1, far: 12, coverageDeg: 96, openSeconds: 3 });
  });

  it("reads the framebuffer scale and the foveation level", () => {
    expect(readTunables("?framebufferScale=0.8&foveation=0.5", TUNABLES).values).toEqual({ framebufferScale: 0.8, foveation: 0.5 });
  });

  it("reads a switch and a choice", () => {
    expect(readTunables("?depthOnly=1&edgeMode=stretch", TUNABLES).values).toEqual({ depthOnly: true, edgeMode: "stretch" });
    expect(readTunables("?depthOnly=false", TUNABLES).values).toEqual({ depthOnly: false });
  });

  it("refuses a value of the wrong kind, and says which", () => {
    const read = readTunables("?near=close&edgeMode=melt&depthOnly=maybe&far=", TUNABLES);
    expect(read.values).toEqual({});
    expect(read.refused.sort()).toEqual(["depthOnly", "edgeMode", "far", "near"]);
  });

  it("leaves alone the parameters that are not tunables", () => {
    expect(readTunables("?debug=1&fail=depth&stats=1&mode=desktop&open=0.5", TUNABLES)).toEqual({ values: {}, refused: [] });
  });

  it("reads how far the canvas grows during the walk-in, which defaults to fifteen per cent", () => {
    expect(TUNABLES.walkinGrow).toBe(0.15);
    expect(readTunables("?walkinGrow=0.3", TUNABLES).values).toEqual({ walkinGrow: 0.3 });
    expect(readTunables("?walkinGrow=lots", TUNABLES).refused).toEqual(["walkinGrow"]);
  });
});
