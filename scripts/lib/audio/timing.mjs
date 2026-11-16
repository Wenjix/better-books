// Narration text and timing.
//
// The page shows the text; the voice reads it. This file makes the text that
// is sent for synthesis, and turns the per-character times that come back
// into the build's timing file: one [seconds, wordIndex] anchor for each
// displayed word (src/book/timing.ts).
//
// A pronunciation map changes only what is sent: { "Pierre": "Pee-air" }. The
// displayed words are never changed, and the times follow them by word order.

/** Words as the page counts them (src/book/layout.ts): split on any white space. */
export const wordsOf = (paragraph) => paragraph.split(/\s+/).filter(Boolean);

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Respell one displayed word for the voice: whole words only, punctuation and endings kept. */
function respell(word, pronunciation) {
  let spoken = word;
  for (const [shown, said] of Object.entries(pronunciation)) {
    // A whole word: not part of a longer one. "Pierre's" is respelled, "Pierrot" is not.
    spoken = spoken.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(shown)}(?![\\p{L}\\p{N}])`, "gu"), said);
  }
  return spoken;
}

/**
 * The text to send, and where each displayed word begins in it.
 *
 * With no respelling the paragraphs are sent exactly as they are displayed,
 * one blank line between them. `wordStarts[i]` is the offset, in characters
 * of the text sent, of the first character spoken for displayed word `i`.
 */
export function spokenText(paragraphs, pronunciation = {}) {
  const words = [];
  const wordStarts = [];
  const respelled = Object.keys(pronunciation).length > 0;
  let text = "";
  paragraphs.forEach((paragraph, p) => {
    if (p > 0) text += "\n\n";
    if (!respelled) {
      // Verbatim: find each word where it stands.
      const pattern = /\S+/g;
      let match;
      while ((match = pattern.exec(paragraph))) {
        words.push(match[0]);
        wordStarts.push([...(text + paragraph.slice(0, match.index))].length);
      }
      text += paragraph;
      return;
    }
    wordsOf(paragraph).forEach((word, i) => {
      if (i > 0) text += " ";
      words.push(word);
      wordStarts.push([...text].length);
      text += respell(word, pronunciation);
    });
  });
  return { text, words, wordStarts };
}

/** Null if the alignment is for exactly this text; otherwise what is wrong with it. */
export function alignmentProblem(text, alignment) {
  if (!alignment || !Array.isArray(alignment.characters)) return "The service returned no alignment for the original text.";
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = alignment;
  if (!Array.isArray(starts) || !Array.isArray(ends) || starts.length !== characters.length || ends.length !== characters.length) {
    return `The alignment has ${characters.length} characters but its times do not go with them.`;
  }
  const sent = [...text];
  const got = characters.join("");
  const gotCharacters = [...got];
  for (let i = 0; i < Math.max(sent.length, gotCharacters.length); i++) {
    if (sent[i] !== gotCharacters[i]) {
      return (
        `The alignment does not match the text that was sent: at character ${i} the text has ${JSON.stringify(sent[i] ?? "")} ` +
        `and the alignment has ${JSON.stringify(gotCharacters[i] ?? "")}. ` +
        `Text: ${JSON.stringify(sent.slice(Math.max(0, i - 12), i + 12).join(""))}; alignment: ${JSON.stringify(gotCharacters.slice(Math.max(0, i - 12), i + 12).join(""))}.`
      );
    }
  }
  return null;
}

const round = (seconds) => Math.round(seconds * 1000) / 1000;

/**
 * The page's timing file from an alignment: one anchor for each displayed
 * word, in seconds. Throws if the alignment is not for the text that was sent.
 */
export function timingFromAlignment(spoken, alignment, duration) {
  const problem = alignmentProblem(spoken.text, alignment);
  if (problem) throw new Error(problem);
  // The service's entries can hold more than one character each; index by character, not by entry.
  const startOfCharacter = [];
  alignment.characters.forEach((entry, i) => {
    for (let k = 0; k < [...entry].length; k++) startOfCharacter.push(alignment.character_start_times_seconds[i]);
  });
  const anchors = [];
  spoken.wordStarts.forEach((at, word) => {
    let time = round(startOfCharacter[at]);
    if (anchors.length > 0 && time <= anchors[anchors.length - 1][0]) time = round(anchors[anchors.length - 1][0] + 0.001);
    if (!(time < duration)) {
      throw new Error(`Word ${word} (${JSON.stringify(spoken.words[word])}) would begin at ${time} s, after the clip has ended at ${duration} s.`);
    }
    anchors.push([time, word]);
  });
  return { duration: round(duration), anchors };
}
