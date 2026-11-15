import { describe, expect, it } from "vitest";
import { type PlateVisit, marginRows } from "./margin.js";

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
