/**
 * The credits page. It is made from the book's own content files, so adding a
 * plate or a note adds its credit: nothing is written here by hand.
 *
 * It follows the ribbons from the plate printed in the book, so it lists the
 * paintings a reader can reach and no test fixtures.
 */

import { FEATURE_WALKIN } from "../features.js";
import { audioCredits } from "./audioCredits.js";
import { walkinCredit } from "./walkinCredit.js";

interface Book {
  title?: string;
  author?: string;
  translator?: string;
  textCredit?: string;
  plate?: string;
  roomPassage?: { chapter: string; source: string };
}

interface PlateMeta {
  title?: string;
  artist?: string;
  year?: number;
  credit?: string;
  placeholder?: boolean;
  walkin?: unknown;
  notes?: string;
  links?: { to?: string }[];
}

interface Note {
  text?: string;
  source?: string;
}

const PLATE_ID = /^[A-Za-z0-9_-]+$/;

async function json<T>(file: string): Promise<T> {
  const response = await fetch(`./content/${file}`);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return (await response.json()) as T;
}

function element(tag: string, text?: string, className?: string): HTMLElement {
  const made = document.createElement(tag);
  if (text !== undefined) made.textContent = text;
  if (className) made.className = className;
  return made;
}

async function build(): Promise<HTMLElement[]> {
  const out: HTMLElement[] = [];
  const book = await json<Book>("book.json");

  out.push(element("h2", "The text"));
  out.push(element("p", [book.author, book.title].filter(Boolean).join(", ") + "."));
  if (book.translator) out.push(element("p", `${book.translator}.`));
  if (book.textCredit) out.push(element("p", book.textCredit));
  if (book.roomPassage) {
    const p = element("p", "The opening passage comes from ");
    const link = document.createElement("a");
    link.href = book.roomPassage.source;
    link.textContent = book.roomPassage.chapter;
    p.append(link, ".");
    out.push(p, element("h2", "The reading room"), element("p",
      "The English Quay ballroom is an imagined setting for Natásha’s first ball in Petersburg. The panorama and the two room studies were made with OpenAI image generation."));
  }

  // The paintings a reader can reach: the book's plate, then wherever its ribbons lead.
  const plates: { id: string; meta: PlateMeta; notes: Note[] }[] = [];
  const queue = typeof book.plate === "string" ? [book.plate] : [];
  while (queue.length > 0 && plates.length < 12) {
    const id = queue.shift()!;
    if (!PLATE_ID.test(id) || plates.some((plate) => plate.id === id)) continue;
    const meta = await json<PlateMeta>(`plates/${id}/meta.json`).catch(() => null);
    if (!meta) continue;
    const notes = meta.notes ? await json<Note[]>(`plates/${id}/${meta.notes}`).catch(() => []) : [];
    plates.push({ id, meta, notes: Array.isArray(notes) ? notes : [] });
    for (const link of meta.links ?? []) if (typeof link.to === "string") queue.push(link.to);
  }

  out.push(element("h2", "The paintings"));
  const demo = new URLSearchParams(location.search).get("social") === "demo";
  for (const { id, meta } of plates) {
    out.push(element("p", `${meta.artist ?? "Unknown painter"}, ${meta.title ?? "untitled"}${meta.year ? `, ${meta.year}` : ""}.`));
    const source = meta.placeholder
      ? "The picture shown is a stand-in drawn for this build; the painting itself is not in it yet."
      : (meta.credit ?? "");
    if (source) out.push(element("p", source, "soft"));
    // The Friends demo offers the book plate's film even before full-reader rollout.
    const clip = walkinCredit(meta, FEATURE_WALKIN || (demo && id === book.plate));
    if (clip) out.push(element("p", clip, "soft"));
  }

  const withNotes = plates.filter((plate) => plate.notes.length > 0);
  if (withNotes.length > 0) {
    out.push(element("h2", "The notes"));
    for (const { meta, notes } of withNotes) {
      out.push(element("p", `In ${meta.title ?? "the plate"}:`));
      const list = element("ul");
      for (const note of notes) {
        if (!note.text || !note.source) continue;
        const item = element("li", `${note.text} `);
        item.append(element("span", `Source: ${note.source}`, "soft"));
        list.append(item);
      }
      out.push(list);
    }
  }

  // The voice and the sounds, if they have been generated: said plainly, from the record the audio scripts keep.
  const audio = audioCredits(await json<unknown>("audio/audio.json").catch(() => null));
  if (audio.length > 0) {
    out.push(element("h2", "The voice and the sounds"));
    for (const line of audio) out.push(element("p", line));
  }

  out.push(element("h2", "Demo friends"));
  out.push(element("p", "The four fictional portraits were created with OpenAI image generation for this local demonstration."));
  out.push(element("h2", "Type and software"));
  out.push(element("p", "The typeface and every piece of software in this build are used under open licences, listed in full with its source."));
  return out;
}

const target = document.getElementById("credits");
if (target) {
  build().then(
    (parts) => target.replaceChildren(...parts),
    () => target.replaceChildren(element("p", "The credits could not be read just now. Reload the page to try again.")),
  );
}
