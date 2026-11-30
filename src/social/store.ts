import { KINDS, MARKS_PER_DEVICE } from "../marks/model.js";
import { fixtures, observations, profiles, replies, type Actor } from "./fixtures.js";

const KEY = "borodino-social-demo-v1";
type Persona = "you" | "maya";
export interface DemoMark {
  id: string;
  actor: Actor;
  plate: string;
  u: number;
  v: number;
  text: string;
  likes: Actor[];
  replies: Partial<Record<Actor, number>>;
}
type Draft = { id: string; plate: string; u: number; v: number; phrase: number; observation: number | null };
const actor = (v: unknown): v is Actor => typeof v === "string" && Object.prototype.hasOwnProperty.call(profiles, v);
const coordinate = (v: unknown) => typeof v === "number" && v >= 0 && v <= 1;
const option = (v: unknown, length: number): v is number => Number.isInteger(v) && Number(v) >= 0 && Number(v) < length;
const id = (v: unknown) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
const seed = (): DemoMark[] =>
  fixtures.map((m) => ({
    id: m.id,
    actor: m.actor,
    plate: "hess",
    u: m.u,
    v: m.v,
    text: m.text,
    likes: [...m.liked],
    replies: {},
  }));

function valid(mark: DemoMark): boolean {
  if (!mark || !id(mark.id) || !actor(mark.actor) || !id(mark.plate) || !coordinate(mark.u) || !coordinate(mark.v))
    return false;
  if (typeof mark.text !== "string" || !mark.text.length || mark.text.length > 160) return false;
  if (!Array.isArray(mark.likes) || !mark.likes.every(actor) || new Set(mark.likes).size !== mark.likes.length)
    return false;
  return (
    !!mark.replies &&
    typeof mark.replies === "object" &&
    !Array.isArray(mark.replies) &&
    Object.entries(mark.replies).every(([who, what]) => actor(who) && option(what, replies.length))
  );
}

const initialActivity = JSON.stringify(seed());
const unreadable = "Unreadable activity. Reset demo activity to restore the examples.";

/** All mutations derive authorship from the current visit. Persona is never persisted. */
export class DemoSocialStore {
  persona: Persona = "you";
  status = "";
  private marks = seed();
  constructor(private readonly storage: Storage | null) {
    try {
      if (!storage) throw Error();
      const raw = storage.getItem(KEY);
      if (!raw) {
        this.save();
        return;
      }
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
      if (
        data?.version === 1 &&
        Array.isArray(data.marks) &&
        data.marks.every(valid) &&
        new Set(data.marks.map((m: DemoMark) => m.id)).size === data.marks.length
      ) {
        const saved: DemoMark[] = data.marks;
        // Older visits already have reactions and authored marks. Insert newly
        // introduced examples in seed order so a pristine visit still compares equal.
        const byId = new Map(saved.map((mark) => [mark.id, mark]));
        const examples = seed().map((mark) => byId.get(mark.id) ?? mark);
        const exampleIds = new Set(examples.map((mark) => mark.id));
        this.marks = [...examples, ...saved.filter((mark) => !exampleIds.has(mark.id))];
        if (this.marks.length !== saved.length) this.save();
      } else this.status = unreadable;
    } catch {
      this.status = "Saved for this visit.";
    }
  }
  list(plate: string): DemoMark[] {
    return this.marks.filter((m) => m.plate === plate);
  }
  /** Every mark, in every painting. */
  all(): readonly DemoMark[] {
    return this.marks;
  }
  own(plate: string): DemoMark[] {
    return this.list(plate).filter((m) => m.actor === this.persona);
  }
  canShare(plate: string): boolean {
    return this.own(plate).length < MARKS_PER_DEVICE;
  }
  get canReset(): boolean {
    return this.status === unreadable || JSON.stringify(this.marks) !== initialActivity;
  }
  share(draft: Draft): DemoMark | undefined {
    const prior = this.marks.find((m) => m.id === draft.id);
    if (prior) return prior.actor === this.persona && prior.plate === draft.plate ? prior : undefined;
    if (
      !id(draft.id) ||
      !id(draft.plate) ||
      !coordinate(draft.u) ||
      !coordinate(draft.v) ||
      !option(draft.phrase, KINDS.length) ||
      (draft.observation !== null && !option(draft.observation, observations.length)) ||
      !this.canShare(draft.plate)
    )
      return;
    const text = [KINDS[draft.phrase], draft.observation === null ? "" : observations[draft.observation]]
      .filter(Boolean)
      .join(" · ");
    const mark: DemoMark = {
      id: draft.id,
      plate: draft.plate,
      u: draft.u,
      v: draft.v,
      actor: this.persona,
      text,
      likes: [],
      replies: {},
    };
    this.marks.push(mark);
    this.save();
    return mark;
  }
  like(id: string, liked: boolean): void {
    const m = this.marks.find((m) => m.id === id);
    if (!m || liked === m.likes.includes(this.persona)) return;
    m.likes = liked ? [...m.likes, this.persona] : m.likes.filter((a) => a !== this.persona);
    this.save();
  }
  post(id: string, sentence: number): void {
    const m = this.marks.find((m) => m.id === id);
    if (!m || !option(sentence, replies.length) || m.replies[this.persona] === sentence) return;
    m.replies[this.persona] = sentence;
    this.save();
  }
  reset(): void {
    this.persona = "you";
    this.marks = seed();
    this.save();
  }
  private save(): void {
    try {
      if (!this.storage) throw Error();
      this.storage.setItem(KEY, JSON.stringify({ version: 1, marks: this.marks }));
      this.status = "";
    } catch {
      this.status = "Saved for this visit.";
    }
  }
}
