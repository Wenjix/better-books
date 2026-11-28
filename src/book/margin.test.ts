import { describe, expect, it } from "vitest";
import { type PlateVisit, demoMarginRows, marginRows } from "./margin.js";

const visit = (over: Partial<PlateVisit>): PlateVisit => ({ id: "hess", name: "Hess", opened: false, count: null, recent: [], marksKnown: false, ...over });
const A = { emblem: 1, colour: 1 };
const B = { emblem: 2, colour: 2 };

describe("marginRows", () => {
  it("shows the sealed count for the book's plate before anything is opened", () => {
    expect(marginRows([visit({ count: { readers: 12, fresh: 0 } })])).toEqual([{ sealed: true, line: "12 readers left marks in the plate ahead", recent: [] }]);
  });

  it("shows a bare row when the count is not known", () => {
    expect(marginRows([visit({})])).toEqual([{ sealed: true, line: null, recent: [] }]);
  });

  it("shows recent readers once the plate has been opened", () => {
    const rows = marginRows([visit({ opened: true, recent: [A, B], marksKnown: true, count: { readers: 3, fresh: 0 } })]);
    expect(rows).toEqual([{ sealed: false, line: "Lately marked by", recent: [A, B] }]);
  });

  it("says so when no other reader has marked an opened plate, and nothing when it cannot know", () => {
    expect(marginRows([visit({ opened: true, marksKnown: true })])[0].line).toBe("No other reader has marked this plate yet");
    expect(marginRows([visit({ opened: true, marksKnown: false })])[0].line).toBeNull();
  });

  it("gives one row to each opened plate, named, and none to a plate not yet opened", () => {
    const rows = marginRows([
      visit({ opened: true, recent: [A], marksKnown: true }),
      visit({ id: "lejeune", name: "Lejeune", opened: true, marksKnown: true }),
      visit({ id: "third", name: "Third" }),
    ]);
    expect(rows).toEqual([
      { sealed: false, line: "Hess · lately marked by", recent: [A] },
      { sealed: false, line: "Lejeune · no other reader's marks yet", recent: [] },
    ]);
  });

  it("keeps to the two rows the foot of the page has room for: the latest two", () => {
    const rows = marginRows([
      visit({ opened: true, marksKnown: true }),
      visit({ id: "b", name: "B", opened: true, marksKnown: true }),
      visit({ id: "c", name: "C", opened: true, marksKnown: true }),
    ]);
    expect(rows.map((r) => r.line)).toEqual(["B · no other reader's marks yet", "C · no other reader's marks yet"]);
  });
});

describe("demoMarginRows", () => {
  const counts = (table: Record<string, [total: number, own: number]>) => (plate: string) => {
    const [total, own] = table[plate] ?? [0, 0];
    return { total, own };
  };

  it("counts the demo marks in the plate ahead, under its seal", () => {
    expect(demoMarginRows([visit({})], counts({ hess: [3, 0] }))).toEqual([{ sealed: true, line: "3 demo marks in the plate ahead", recent: [] }]);
    expect(demoMarginRows([visit({})], counts({}))[0].line).toBe("No marks in the plate ahead yet");
  });

  it("says which of an opened plate's marks are the reader's own", () => {
    expect(demoMarginRows([visit({ opened: true })], counts({ hess: [3, 0] }))[0]).toEqual({ sealed: false, line: "3 demo marks from friends", recent: [] });
    expect(demoMarginRows([visit({ opened: true })], counts({ hess: [4, 1] }))[0].line).toBe("4 demo marks, 1 of them yours");
    expect(demoMarginRows([visit({ opened: true })], counts({ hess: [1, 1] }))[0].line).toBe("1 demo mark, yours");
    expect(demoMarginRows([visit({ opened: true })], counts({ hess: [2, 2] }))[0].line).toBe("2 demo marks, all yours");
  });

  it("names each opened plate, never prints a bare nought, and leaves out a plate not yet opened", () => {
    const rows = demoMarginRows(
      [visit({ opened: true }), visit({ id: "lejeune", name: "Lejeune", opened: true }), visit({ id: "third", name: "Third" })],
      counts({ hess: [4, 1] }),
    );
    expect(rows.map((row) => row.line)).toEqual(["Hess \u00b7 4 demo marks, 1 yours", "Lejeune \u00b7 no marks yet"]);
  });
});
