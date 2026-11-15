/**
 * Narration timing.
 *
 * A timing file says when words begin: `anchors` is a list of
 * [seconds, wordIndex] pairs, and the words between two anchors are spread
 * evenly across the time between them. Two anchors (the first word and one
 * more) already give a usable pace; one per sentence follows a real reading
 * closely; one per word is exact.
 *
 * Words are counted across the whole page text, starting at 0. Line breaks
 * are not part of the file, so the type can be reset without retiming.
 *
 *   { "duration": 44.3, "anchors": [[0.6, 0], [7.1, 16], [31.9, 81]] }
 */

export type Anchor = readonly [time: number, word: number];

export interface Timing {
  /** Length of the clip, seconds. */
  duration: number;
  wordCount: number;
  anchors: Anchor[];
}

export function parseTiming(raw: unknown, wordCount: number): Timing {
  if (!raw || typeof raw !== "object") {
    throw new Error("Timing file: expected an object with duration and anchors.");
  }
  const { duration, anchors } = raw as { duration?: unknown; anchors?: unknown };
  if (typeof duration !== "number" || !(duration > 0)) {
    throw new Error("Timing file: duration must be a positive number of seconds.");
  }
  if (!Array.isArray(anchors) || anchors.length === 0) {
    throw new Error("Timing file: anchors must be a non-empty list of [seconds, wordIndex] pairs.");
  }

  const parsed: Anchor[] = [];
  for (const [i, anchor] of anchors.entries()) {
    if (!Array.isArray(anchor) || anchor.length !== 2 || !anchor.every(Number.isFinite)) {
      throw new Error(`Timing file: anchor ${i} must be a [seconds, wordIndex] pair.`);
    }
    const [time, word] = anchor as [number, number];
    if (i === 0 && word !== 0) {
      throw new Error("Timing file: the first anchor must be word 0.");
    }
    if (i > 0 && (time <= parsed[i - 1][0] || word <= parsed[i - 1][1])) {
      throw new Error(`Timing file: anchor ${i} must increase in both time and word index.`);
    }
    if (!Number.isInteger(word) || word < 0 || word >= wordCount) {
      throw new Error(`Timing file: anchor ${i} points at word ${word}, but the text has ${wordCount} words.`);
    }
    if (time < 0 || time >= duration) {
      throw new Error(`Timing file: anchor ${i} is at ${time} s, outside the clip's duration of ${duration} s.`);
    }
    parsed.push([time, word]);
  }
  return { duration, wordCount, anchors: parsed };
}

/** The anchor at or before `index`, and the one after it (or the end of the clip). */
function segment(timing: Timing, index: number): [Anchor, Anchor] {
  const next = timing.anchors[index + 1] ?? ([timing.duration, timing.wordCount] as const);
  return [timing.anchors[index], next];
}

/** Index of the word being spoken at `time`. */
export function wordAt(timing: Timing, time: number): number {
  const { anchors, duration, wordCount } = timing;
  if (time <= anchors[0][0]) return 0;
  if (time >= duration) return wordCount - 1;
  let i = anchors.length - 1;
  while (i > 0 && anchors[i][0] > time) i -= 1;
  const [[t0, w0], [t1, w1]] = segment(timing, i);
  const position = w0 + ((time - t0) / (t1 - t0)) * (w1 - w0);
  return Math.min(w1 - 1, Math.floor(position + 1e-9));
}

/** When a word begins, seconds. */
export function timeOfWord(timing: Timing, word: number): number {
  const { anchors, wordCount } = timing;
  const w = Math.min(wordCount - 1, Math.max(0, word));
  let i = anchors.length - 1;
  while (i > 0 && anchors[i][1] > w) i -= 1;
  const [[t0, w0], [t1, w1]] = segment(timing, i);
  return t0 + ((w - w0) / (w1 - w0)) * (t1 - t0);
}

/**
 * A timing made up from the length of the text alone: an even 150 words a
 * minute, with a little quiet at each end. Used when the timing file cannot
 * be had, so the lit line still moves down the page.
 */
export function evenTiming(wordCount: number): Timing {
  const leadIn = 0.6;
  const tail = 0.8;
  const speaking = (wordCount / 150) * 60;
  return { duration: leadIn + speaking + tail, wordCount, anchors: [[leadIn, 0], [leadIn + speaking, Math.max(1, wordCount - 1)]] };
}
