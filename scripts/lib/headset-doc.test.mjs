import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TUNABLES, readTunables } from "../../src/tunables.ts";
import { readDebugOptions } from "../../src/dev/debugOptions.ts";

const FILE = "docs/headset-check.md";
/** Every `name=value` the script puts in a URL: written in the text as `?name=value` or `&name=value`. */
const named = () => [...readFileSync(FILE, "utf8").matchAll(/[?&]([A-Za-z][A-Za-z0-9]*)=([^\s`&|)]*)/g)].map((m) => ({ name: m[1], value: m[2] }));
const SWITCHES = ["debug", "stats", "mode", "plate", "state", "open", "fail", "loop", "walkin", "social"];

describe("the headset script", () => {
  it("exists, and covers what the session has to settle", () => {
    expect(existsSync(FILE)).toBe(true);
    const text = readFileSync(FILE, "utf8").toLowerCase();
    for (const topic of ["frame rate", "legib", "reach", "opening", "pinch", "sound", "headset off", "mark"]) expect(text).toContain(topic);
  });

  it("names only parameters the build really reads from the URL", () => {
    const params = named();
    expect(params.length).toBeGreaterThan(20);
    for (const { name } of params) {
      expect(Object.keys(TUNABLES).includes(name) || SWITCHES.includes(name), `"${name}" is in ${FILE} but is not a tunable or a switch`).toBe(true);
    }
  });

  it("gives every tunable a value the build accepts", () => {
    for (const { name, value } of named().filter((p) => Object.keys(TUNABLES).includes(p.name))) {
      const read = readTunables(`?${name}=${value}`, TUNABLES);
      expect(read.refused, `${FILE} writes ${name}=${value}, which the build refuses`).toEqual([]);
      expect(read.values).toHaveProperty(name);
    }
  });

  it("writes the switches the way the build reads them", () => {
    for (const { value } of named().filter((p) => p.name === "social")) expect(value).toBe("demo");
    expect(readDebugOptions("?debug=1").panel).toBe(true);
    expect(readDebugOptions("?stats=1").stats).toBe(true);
    for (const { name, value } of named().filter((p) => p.name === "fail")) {
      expect(readDebugOptions(`?fail=${value}`).fail.size, `fail=${value}`).toBe(value.split(",").length);
    }
  });
});
