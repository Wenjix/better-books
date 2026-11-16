// The proper nouns in a passage, for someone to check by ear.
//
// A word is taken for a name if it is capitalised where no sentence begins.
// Once a word is known to be a name, every time it is said is counted, the
// start of a sentence included. Neighbouring names are kept together.

const core = (word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/u, "");
const capitalised = (word) => /^\p{Lu}\p{Ll}/u.test(word) || /^\p{Lu}{2,}$/u.test(word);
const endsSentence = (word) => /[.!?]["'”’)]*$/u.test(word);

export function properNouns(paragraphs) {
  // First pass: which words are names at all.
  const names = new Set();
  for (const paragraph of paragraphs) {
    let sentenceStart = true;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const bare = core(word);
      if (!sentenceStart && bare !== "I" && capitalised(bare)) names.add(bare);
      sentenceStart = endsSentence(word);
    }
  }
  // Second pass: count them, joining names that stand side by side.
  const counts = new Map();
  for (const paragraph of paragraphs) {
    let run = [];
    const flush = () => {
      if (run.length > 0) counts.set(run.join(" "), (counts.get(run.join(" ")) ?? 0) + 1);
      run = [];
    };
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const bare = core(word);
      if (names.has(bare)) run.push(bare);
      else flush();
      // Punctuation after a name ends the run: "Borodino, and Pierre" is two names.
      if (run.length > 0 && /[^\p{L}\p{N}]$/u.test(word.replace(/['’]s$/u, ""))) flush();
    }
    flush();
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
}
