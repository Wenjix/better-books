import { describe, expect, it } from "vitest";
import { type Activatable, StateMachine } from "./machine.js";

class Target implements Activatable {
  enabled: boolean | null = null;
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }
}

function setup() {
  const log: string[] = [];
  const a = new Target();
  const b = new Target();
  const shared = new Target();
  const machine = new StateMachine<"book" | "page">(
    {
      book: {
        targets: [a, shared],
        enter: (from) => log.push(`enter book from ${from}`),
        exit: (to) => log.push(`exit book to ${to}`),
        update: (dt) => log.push(`update book ${dt}`),
      },
      page: {
        targets: [b, shared],
        enter: (from) => log.push(`enter page from ${from}`),
        update: (dt) => log.push(`update page ${dt}`),
      },
    },
    "book",
  );
  return { machine, log, a, b, shared };
}

describe("StateMachine", () => {
  it("starts in the initial state with only that state's targets enabled", () => {
    const { machine, log, a, b, shared } = setup();
    expect(machine.state).toBe("book");
    expect(machine.isTransitioning).toBe(false);
    expect([a.enabled, b.enabled, shared.enabled]).toEqual([true, false, true]);
    expect(log).toEqual(["enter book from null"]);
  });

  it("an immediate go() runs exit then enter and swaps the active targets", () => {
    const { machine, log, a, b, shared } = setup();
    expect(machine.go("page")).toBe(true);
    expect(machine.state).toBe("page");
    expect([a.enabled, b.enabled, shared.enabled]).toEqual([false, true, true]);
    expect(log.slice(1)).toEqual(["exit book to page", "enter page from book"]);
  });

  it("leaves nothing pinchable while a transition runs", () => {
    const { machine, a, b, shared } = setup();
    machine.go("page", { duration: 2 });
    expect(machine.isTransitioning).toBe(true);
    expect(machine.state).toBe("book");
    expect(machine.destination).toBe("page");
    expect([a.enabled, b.enabled, shared.enabled]).toEqual([false, false, false]);
  });

  it("reports the current state as its destination once settled", () => {
    const { machine } = setup();
    expect(machine.destination).toBe("book");
    machine.go("page", { duration: 1 });
    machine.update(1);
    expect(machine.destination).toBe("page");
  });

  it("steps a transition from 0 to exactly 1, then enters the next state", () => {
    const { machine, log, b } = setup();
    const steps: number[] = [];
    machine.go("page", { duration: 2, step: (p) => steps.push(p) });
    machine.update(0.5);
    machine.update(5);
    expect(steps).toEqual([0, 0.25, 1]);
    expect(machine.state).toBe("page");
    expect(machine.isTransitioning).toBe(false);
    expect(b.enabled).toBe(true);
    expect(log).toContain("enter page from book");
  });

  it("refuses go() while a transition is running", () => {
    const { machine } = setup();
    machine.go("page", { duration: 2 });
    expect(machine.go("book")).toBe(false);
    machine.update(2);
    expect(machine.state).toBe("page");
  });

  it("refuses go() to the state it is already in", () => {
    const { machine, log } = setup();
    expect(machine.go("book")).toBe(false);
    expect(log).toEqual(["enter book from null"]);
  });

  it("updates only a settled state", () => {
    const { machine, log } = setup();
    machine.update(0.1);
    machine.go("page", { duration: 1 });
    machine.update(0.4);
    machine.update(0.6);
    machine.update(0.2);
    const updates = log.filter((line) => line.startsWith("update"));
    expect(updates).toEqual(["update book 0.1", "update page 0.2"]);
  });
});
