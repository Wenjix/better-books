/**
 * Line breaking for the printed page. No canvas here: the caller passes in a
 * function that measures text, so this runs the same in tests and on the page.
 */

export interface Line {
  words: string[];
  /** Index of the line's first and last word, counted across the whole text. */
  firstWord: number;
  lastWord: number;
  /** True for the last line of a paragraph, which is never justified. */
  paragraphEnd: boolean;
  /** Space before the first word, in the measurer's units. */
  indent: number;
  /** Natural width of the words, without the indent. */
  width: number;
}

type WidthOf = (text: string) => number;

const wordsOf = (paragraph: string): string[] => paragraph.split(/\s+/).filter(Boolean);

export function countWords(paragraphs: string[]): number {
  return paragraphs.reduce((total, paragraph) => total + wordsOf(paragraph).length, 0);
}

/** Greedy line breaking. Every paragraph after the first gets a first-line indent. */
export function breakLines(
  paragraphs: string[],
  measure: number,
  widthOf: WidthOf,
  indent = 0,
): Line[] {
  const lines: Line[] = [];
  let first = 0;
  paragraphs.forEach((paragraph, paragraphIndex) => {
    let current: string[] = [];
    let lineIndent = paragraphIndex > 0 ? indent : 0;
    const push = (paragraphEnd: boolean): void => {
      lines.push({
        words: current,
        firstWord: first,
        lastWord: first + current.length - 1,
        paragraphEnd,
        indent: lineIndent,
        width: widthOf(current.join(" ")),
      });
      first += current.length;
      current = [];
      lineIndent = 0;
    };
    for (const word of wordsOf(paragraph)) {
      const wouldBe = lineIndent + widthOf([...current, word].join(" "));
      if (current.length > 0 && wouldBe > measure) push(false);
      current.push(word);
    }
    if (current.length > 0) push(true);
  });
  return lines;
}

/** The line that holds a word. Words outside the text clamp to the first or last line. */
export function lineOfWord(lines: Line[], word: number): number {
  if (word <= lines[0].lastWord) return 0;
  for (let i = 1; i < lines.length; i++) {
    if (word <= lines[i].lastWord) return i;
  }
  return lines.length - 1;
}

/**
 * Where each word of a line starts, measured from the line's own start.
 * Full lines are justified to `available`; a paragraph's last line, and any
 * line that would need gaps wider than `maxStretch` spaces, keep natural spacing.
 */
export function wordOffsets(
  line: Line,
  available: number,
  widthOf: WidthOf,
  maxStretch = 3,
): number[] {
  const { words } = line;
  const natural = words.map((_, i) => (i === 0 ? 0 : widthOf(`${words.slice(0, i).join(" ")} `)));
  const gaps = words.length - 1;
  if (line.paragraphEnd || gaps === 0) return natural;
  const space = widthOf(" ");
  const extra = (available - widthOf(words.join(" "))) / gaps;
  if (extra <= 0 || space + extra > maxStretch * space) return natural;
  return natural.map((x, i) => x + extra * i);
}
