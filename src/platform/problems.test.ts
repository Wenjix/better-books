import { describe, expect, it } from "vitest";
import { ProblemLog } from "./problems.js";

describe("ProblemLog", () => {
  it("keeps the latest few problems, newest last", () => {
    const log = new ProblemLog(3, () => {});
    for (const n of [1, 2, 3, 4]) log.note(`problem ${n}`);
    expect(log.recent()).toEqual(["problem 2", "problem 3", "problem 4"]);
  });

  it("adds the reason when one is given, in a line short enough for a panel", () => {
    const log = new ProblemLog(3, () => {});
    log.note("The depth for plate hess did not load; it opens flat.", new Error("404 Not Found"));
    expect(log.recent()[0]).toBe("The depth for plate hess did not load; it opens flat. (404 Not Found)");
    log.note("x", new Error("y".repeat(400)));
    expect(log.recent()[1].length).toBeLessThanOrEqual(160);
  });

  it("writes each expected step down to the console as information, not as an error", () => {
    const seen: string[] = [];
    const log = new ProblemLog(3, (line) => seen.push(line));
    log.note("Audio is off; the page reads on in silence.");
    expect(seen).toEqual(["[step down] Audio is off; the page reads on in silence."]);
  });

  it("counts errors nobody caught, and keeps them too", () => {
    const log = new ProblemLog(5, () => {});
    const page = new EventTarget();
    log.watch(page);
    page.dispatchEvent(Object.assign(new Event("error"), { message: "boom" }));
    page.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new Error("lost promise") }));
    expect(log.uncaught).toBe(2);
    expect(log.recent()).toEqual(["Uncaught: boom", "Unhandled rejection: lost promise"]);
  });

  it("tells a listener when something new is noted", () => {
    const log = new ProblemLog(3, () => {});
    let calls = 0;
    log.onChange(() => (calls += 1));
    log.note("a");
    expect(calls).toBe(1);
  });
});
