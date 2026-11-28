import { describe, expect, it } from "vitest";
import { type VisitFacts, visitLine } from "./visitLine.js";

const facts = (over: Partial<VisitFacts>): VisitFacts => ({ state: "page", marks: 0, likes: 0, replies: 0, demo: false, ...over });

describe("visitLine", () => {
  it("says nothing when there is no visit to pick up", () => {
    expect(visitLine(null)).toBe("");
  });

  it("says where the reader's place is kept", () => {
    expect(visitLine(facts({}))).toBe("Your place is kept on the chapter page.");
    expect(visitLine(facts({ state: "plate" }))).toBe("Your place is kept inside the painting.");
    expect(visitLine(facts({ state: "inside" }))).toBe("Your place is kept inside the painting.");
  });

  it("counts the marks the reader has left", () => {
    expect(visitLine(facts({ state: "inside", marks: 1 }))).toBe("Your place is kept inside the painting. You have left 1 mark.");
    expect(visitLine(facts({ marks: 3 }))).toBe("Your place is kept on the chapter page. You have left 3 marks.");
  });

  it("says what the demo friends gave those marks, and that they are the demo's", () => {
    expect(visitLine(facts({ state: "inside", marks: 1, likes: 1, replies: 1, demo: true }))).toBe(
      "Your place is kept inside the painting. You have left 1 mark; demo friends gave it 1 like and 1 reply.",
    );
    expect(visitLine(facts({ marks: 2, likes: 3, demo: true }))).toBe(
      "Your place is kept on the chapter page. You have left 2 marks; demo friends gave them 3 likes.",
    );
    expect(visitLine(facts({ marks: 2, replies: 2, demo: true }))).toContain("gave them 2 replies.");
  });

  it("never reports answers to marks that were not left", () => {
    expect(visitLine(facts({ likes: 4, replies: 2, demo: true }))).toBe("Your place is kept on the chapter page.");
  });
});
