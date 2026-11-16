import { describe, expect, it } from "vitest";
import { alignmentProblem, spokenText, timingFromAlignment } from "./timing.mjs";

/** An alignment as the service returns it: one entry for each character, each lasting `step` seconds. */
function align(text, step = 0.1, lead = 0.2) {
  const characters = [...text];
  return {
    characters,
    character_start_times_seconds: characters.map((_, i) => +(lead + i * step).toFixed(3)),
    character_end_times_seconds: characters.map((_, i) => +(lead + (i + 1) * step).toFixed(3)),
  };
}

const PAGE = ["Mounting the steps Pierre looked, spellbound.", "Nearer at hand glittered cornfields."];

describe("spokenText", () => {
  it("sends the text exactly as it is displayed, paragraphs apart, when nothing is respelled", () => {
    const spoken = spokenText(PAGE);
    expect(spoken.text).toBe("Mounting the steps Pierre looked, spellbound.\n\nNearer at hand glittered cornfields.");
    expect(spoken.words).toEqual(["Mounting", "the", "steps", "Pierre", "looked,", "spellbound.", "Nearer", "at", "hand", "glittered", "cornfields."]);
  });

  it("knows where each displayed word starts in the text that is sent", () => {
    const spoken = spokenText(PAGE);
    expect(spoken.wordStarts).toHaveLength(11);
    spoken.wordStarts.forEach((at, i) => expect(spoken.text.slice(at, at + spoken.words[i].length)).toBe(spoken.words[i]));
  });

  it("counts words as the page does: split on any white space", () => {
    expect(spokenText(["One  two\tthree", " four "]).words).toEqual(["One", "two", "three", "four"]);
  });

  it("respells a word for the voice only, keeping the punctuation round it", () => {
    const spoken = spokenText(PAGE, { Pierre: "Pee-air", cornfields: "corn fields" });
    expect(spoken.text).toBe("Mounting the steps Pee-air looked, spellbound.\n\nNearer at hand glittered corn fields.");
    // The displayed words are untouched, and still eleven of them.
    expect(spoken.words[3]).toBe("Pierre");
    expect(spoken.words).toHaveLength(11);
    expect(spoken.text.slice(spoken.wordStarts[3], spoken.wordStarts[3] + 7)).toBe("Pee-air");
    expect(spoken.text.slice(spoken.wordStarts[10])).toBe("corn fields.");
  });

  it("respells every occurrence, and only whole words", () => {
    const spoken = spokenText(["Pierre saw Pierre's hat; Pierrot did not."], { Pierre: "Pee-air" });
    expect(spoken.text).toBe("Pee-air saw Pee-air's hat; Pierrot did not.");
  });
});

describe("alignmentProblem", () => {
  it("finds nothing wrong when the characters are the text that was sent", () => {
    const { text } = spokenText(PAGE);
    expect(alignmentProblem(text, align(text))).toBeNull();
  });

  it("says where the characters stop matching: a normalised alignment is not the original text", () => {
    const { text } = spokenText(["It was 1812."]);
    const problem = alignmentProblem(text, align("It was eighteen twelve."));
    expect(problem).toMatch(/character 7/);
    expect(problem).toMatch(/"1"/);
  });

  it("refuses an alignment with no characters, or with times that do not go with them", () => {
    expect(alignmentProblem("Hello", null)).toMatch(/no alignment/i);
    const broken = align("Hello");
    broken.character_start_times_seconds.pop();
    expect(alignmentProblem("Hello", broken)).toMatch(/times/);
  });
});

describe("timingFromAlignment", () => {
  it("gives one anchor for each displayed word: [seconds, word index], as the page's timing file wants", () => {
    const spoken = spokenText(PAGE);
    const timing = timingFromAlignment(spoken, align(spoken.text), 12);
    expect(timing.duration).toBe(12);
    expect(timing.anchors).toHaveLength(11);
    expect(timing.anchors[0]).toEqual([0.2, 0]);
    // "the" starts after "Mounting " (9 characters).
    expect(timing.anchors[1]).toEqual([1.1, 1]);
    // The first word of the second paragraph: after the first paragraph (45 characters) and two line breaks.
    expect(timing.anchors[6]).toEqual([+(0.2 + 47 * 0.1).toFixed(3), 6]);
  });

  it("follows the displayed words by word order when words are respelled", () => {
    const spoken = spokenText(PAGE, { Pierre: "Pee-air", cornfields: "corn fields" });
    const timing = timingFromAlignment(spoken, align(spoken.text), 12);
    expect(timing.anchors).toHaveLength(11);
    expect(timing.anchors.map(([, word]) => word)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // "looked," comes later than it would have: "Pee-air" is one character longer than "Pierre".
    const plain = timingFromAlignment(spokenText(PAGE), align(spokenText(PAGE).text), 12);
    expect(timing.anchors[4][0]).toBeCloseTo(plain.anchors[4][0] + 0.1, 6);
  });

  it("keeps the anchors strictly rising even where two words are given the same instant", () => {
    const spoken = spokenText(["a b c"]);
    const alignment = align(spoken.text);
    alignment.character_start_times_seconds = alignment.character_start_times_seconds.map(() => 0.5);
    const times = timingFromAlignment(spoken, alignment, 3).anchors.map(([time]) => time);
    expect(times[1]).toBeGreaterThan(times[0]);
    expect(times[2]).toBeGreaterThan(times[1]);
  });

  it("fails loudly when the alignment is for other text", () => {
    const spoken = spokenText(PAGE);
    expect(() => timingFromAlignment(spoken, align("Something else entirely."), 12)).toThrow(/does not match/);
  });

  it("fails when a word would begin after the clip has ended", () => {
    const spoken = spokenText(PAGE);
    expect(() => timingFromAlignment(spoken, align(spoken.text), 2)).toThrow(/after the clip/);
  });
});
