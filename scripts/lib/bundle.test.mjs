import { describe, expect, it } from "vitest";
import { analyseBundle, bundleReport } from "./bundle.mjs";

const chunk = (fileName, over = {}) => ({ fileName, isEntry: false, facadeModuleId: null, imports: [], dynamicImports: [], modules: [], bytes: 1000, ...over });

// The book's page loads index, which statically pulls in vendor; the world scene and the debug panel are only ever asked for.
const CHUNKS = [
  chunk("assets/index.js", { isEntry: true, facadeModuleId: "/repo/index.html", imports: ["assets/vendor.js"], dynamicImports: ["assets/world.js", "assets/debugPanel.js"], modules: ["/repo/src/index.ts"], bytes: 50_000 }),
  chunk("assets/vendor.js", { modules: ["/repo/node_modules/three/build/three.module.js", "/repo/node_modules/@iwsdk/core/dist/index.js"], bytes: 2_000_000 }),
  chunk("assets/world.js", { imports: ["assets/vendor.js", "assets/spark.js"], modules: ["/repo/src/world/world.ts"], bytes: 3_000 }),
  chunk("assets/spark.js", { modules: ["/repo/node_modules/@sparkjsdev/spark/dist/spark.module.js"], bytes: 900_000 }),
  chunk("assets/debugPanel.js", { modules: ["/repo/src/dev/debugPanel.ts"], bytes: 4_000 }),
  chunk("assets/credits.js", { isEntry: true, facadeModuleId: "/repo/credits.html", modules: ["/repo/src/pages/credits.ts"], bytes: 2_000 }),
];
const PACKAGES = { SparkJS: "/@sparkjsdev/spark/", "Three.js": "/node_modules/three/" };

describe("analyseBundle", () => {
  it("finds the first bundle: the page's entry and everything it imports outright", () => {
    const found = analyseBundle(CHUNKS, "index.html", PACKAGES);
    expect(found.first.map((c) => c.fileName)).toEqual(["assets/index.js", "assets/vendor.js"]);
    expect(found.firstBytes).toBe(2_050_000);
  });

  it("finds what is only fetched when asked for, and what that brings with it", () => {
    const found = analyseBundle(CHUNKS, "index.html", PACKAGES);
    expect(found.lazy.map((c) => c.fileName).sort()).toEqual(["assets/debugPanel.js", "assets/spark.js", "assets/world.js"]);
  });

  it("leaves another page's entry out of both", () => {
    const found = analyseBundle(CHUNKS, "index.html", PACKAGES);
    expect([...found.first, ...found.lazy].map((c) => c.fileName)).not.toContain("assets/credits.js");
  });

  it("says where each named package landed", () => {
    const found = analyseBundle(CHUNKS, "index.html", PACKAGES);
    expect(found.packages).toEqual([
      { name: "SparkJS", files: ["assets/spark.js"], inFirst: false },
      { name: "Three.js", files: ["assets/vendor.js"], inFirst: true },
    ]);
  });

  it("notices a package that slipped into the first bundle", () => {
    const leaked = CHUNKS.map((c) => (c.fileName === "assets/index.js" ? { ...c, imports: ["assets/vendor.js", "assets/spark.js"] } : c));
    expect(analyseBundle(leaked, "index.html", PACKAGES).packages[0]).toEqual({ name: "SparkJS", files: ["assets/spark.js"], inFirst: true });
  });

  it("says so when a package is in no chunk at all", () => {
    const without = CHUNKS.filter((c) => c.fileName !== "assets/spark.js").map((c) => ({ ...c, imports: c.imports.filter((f) => f !== "assets/spark.js") }));
    expect(analyseBundle(without, "index.html", PACKAGES).packages[0]).toEqual({ name: "SparkJS", files: [], inFirst: false });
  });
});

describe("bundleReport", () => {
  it("writes it out for a person to read", () => {
    const text = bundleReport(analyseBundle(CHUNKS, "index.html", PACKAGES));
    expect(text).toMatch(/First bundle.*2[.,]05 MB/s);
    expect(text).toMatch(/SparkJS\s+outside the first bundle\s+assets\/spark\.js/);
    expect(text).toMatch(/Three\.js\s+in the first bundle\s+assets\/vendor\.js/);
  });
});
