import { describe, expect, it } from "vitest";
import { breakLines, countWords, lineOfWord, wordOffsets } from "./layout.js";

// A fixed-width "font": every character is one unit wide.
const widthOf = (text: string): number => text.length;

describe("breakLines", () => {
  it("fills each line up to the measure", () => {
    const lines = breakLines(["aaa bbb ccc ddd"], 7, widthOf);
    expect(lines.map((l) => l.words.join(" "))).toEqual(["aaa bbb", "ccc ddd"]);
  });

  it("numbers words across paragraphs and marks paragraph ends", () => {
    const lines = breakLines(["aa bb", "cc dd ee"], 100, widthOf);
    expect(lines.map((l) => [l.firstWord, l.lastWord, l.paragraphEnd])).toEqual([
      [0, 1, true],
      [2, 4, true],
    ]);
  });

  it("indents the first line of every paragraph after the first", () => {
    const lines = breakLines(["aaa bbb", "ccc ddd"], 7, widthOf, 2);
    expect(lines.map((l) => [l.words.join(" "), l.indent])).toEqual([
      ["aaa bbb", 0],
      ["ccc", 2],
      ["ddd", 0],
    ]);
  });

  it("gives a word that is wider than the measure a line of its own", () => {
    const lines = breakLines(["a extraordinarily b"], 5, widthOf);
    expect(lines.map((l) => l.words.join(" "))).toEqual(["a", "extraordinarily", "b"]);
  });
});

describe("lineOfWord", () => {
  const lines = breakLines(["aaa bbb ccc ddd eee"], 7, widthOf);
  it("finds the line that holds a word", () => {
    expect([0, 1, 2, 3, 4].map((w) => lineOfWord(lines, w))).toEqual([0, 0, 1, 1, 2]);
  });
  it("clamps a word outside the text to the nearest line", () => {
    expect(lineOfWord(lines, -3)).toBe(0);
    expect(lineOfWord(lines, 99)).toBe(2);
  });
});

describe("countWords", () => {
  it("counts whitespace-separated words in every paragraph", () => {
    expect(countWords(["aa  bb", " cc dd ee "])).toBe(5);
  });
});

describe("wordOffsets", () => {
  it("spreads a full line so its last word ends at the measure", () => {
    const [line] = breakLines(["aaa bb c", "x"], 10, widthOf);
    const xs = wordOffsets({ ...line, paragraphEnd: false }, 10, widthOf);
    expect(xs[0]).toBe(0);
    expect(xs[2] + widthOf("c")).toBeCloseTo(10);
  });
  it("leaves the last line of a paragraph at its natural spacing", () => {
    const [line] = breakLines(["aaa bb c"], 20, widthOf);
    expect(wordOffsets(line, 20, widthOf)).toEqual([0, 4, 7]);
  });
  it("does not stretch a short line into rivers", () => {
    const [line] = breakLines(["aa bb", "x"], 20, widthOf);
    expect(wordOffsets({ ...line, paragraphEnd: false }, 20, widthOf)).toEqual([0, 3]);
  });
});
