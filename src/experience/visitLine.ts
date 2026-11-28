/**
 * One line for the first page when there is a visit to pick up: where the
 * reader's place is kept, and what they have left in the paintings. It is
 * what a reader sees on finishing, and again when they come back, so it says
 * only what is true on this device.
 */
export interface VisitFacts {
  /** Where the visit is picked up. */
  state: "page" | "plate" | "inside";
  /** Marks the reader has left, in every painting. */
  marks: number;
  /** Likes and replies those marks have had from anyone but the reader. */
  likes: number;
  replies: number;
  /** The marks and the answers are the demonstration's: fictional friends, kept on this device. */
  demo: boolean;
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function visitLine(facts: VisitFacts | null): string {
  if (!facts) return "";
  const place = `Your place is kept ${facts.state === "page" ? "on the chapter page" : "inside the painting"}.`;
  if (facts.marks <= 0) return place;
  const left = `You have left ${count(facts.marks, "mark", "marks")}`;
  const answers = [facts.likes > 0 ? count(facts.likes, "like", "likes") : "", facts.replies > 0 ? count(facts.replies, "reply", "replies") : ""].filter(Boolean);
  if (answers.length === 0) return `${place} ${left}.`;
  const who = facts.demo ? "demo friends" : "other readers";
  return `${place} ${left}; ${who} gave ${facts.marks === 1 ? "it" : "them"} ${answers.join(" and ")}.`;
}
