import { countWords } from "../book/layout.js";
import { checkAudio } from "./checkAudio.js";
import { parseTiming } from "../book/timing.js";
import { LINKS_PER_PLATE, MAX_TEXTURE, NOTES_PER_PLATE, type PlateShape, linkProblems, noteProblems, shapeProblems } from "./rules.js";
import { WALKIN_BYTES_LIMIT, type Walkin, walkinProblems } from "../walkin/meta.js";

/**
 * Checks everything under public/content before it ships. Run it with
 * `npm run check:content`. It reads through a small interface, so the same
 * code is tested against made-up files.
 */

export interface ContentSource {
  /** The bytes of a file under public/content, or null if it is not there. */
  read(path: string): Uint8Array | null;
  /** The names of the folders under plates/. */
  plates(): string[];
  /** The SHA-256 of a file, in hex, if this source can give it. Used to tell that a file is the one that was measured. */
  digest?(path: string): string | null;
}

export interface ImageSize {
  width: number;
  height: number;
  /** PNG only. */
  bitDepth?: number;
  colourType?: number;
  interlaced?: boolean;
}

/** The size of a PNG or JPEG, read from its header. Null for anything else. */
export function imageSize(bytes: Uint8Array): ImageSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 29 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    return {
      width: view.getUint32(16),
      height: view.getUint32(20),
      bitDepth: bytes[24],
      colourType: bytes[25],
      interlaced: bytes[28] !== 0,
    };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length && bytes[offset] === 0xff) {
      const marker = bytes[offset + 1];
      // The frame headers (SOF0 to SOF15, apart from three that are tables) carry the size.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
      }
      offset += 2 + view.getUint16(offset + 2);
    }
  }
  return null;
}

const ratio = (a: number, b: number): string => (a / b).toFixed(3);
const differs = (a: number, b: number): boolean => Math.abs(a / b - 1) > 0.02;

/**
 * Every problem found. An empty list means the content is good to ship.
 * `shape` is the shared shape a plate's own overrides are laid over: the tunables.
 */
export function checkContent(source: ContentSource, shape?: PlateShape): string[] {
  const problems: string[] = [];

  // Undefined means the file is absent or unreadable; a problem was already
  // recorded. A `null` here is a file that really says "null", and is checked.
  const json = (path: string): unknown => {
    const bytes = source.read(path);
    if (!bytes) {
      problems.push(`${path} is missing.`);
      return undefined;
    }
    try {
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      problems.push(`${path} is not valid JSON.`);
      return undefined;
    }
  };

  /** A file named by a field of another file. */
  const referenced = (owner: string, field: string, path: string, name: unknown): Uint8Array | null => {
    if (typeof name !== "string" || name === "") {
      problems.push(`${owner}: ${field} must name a file.`);
      return null;
    }
    const bytes = source.read(path);
    if (!bytes) problems.push(`${owner}: ${field} names "${name}", which is missing.`);
    return bytes;
  };

  // --- The book ---------------------------------------------------------------
  const book = json("book.json") as {
    title?: string;
    author?: string;
    edition?: string[];
    part?: string;
    chapter?: string;
    translator?: string;
    turnHint?: string;
    page?: { heading?: string; paragraphs?: string[]; audio?: string; timing?: string };
    plate?: string;
  } | null;
  const plates = source.plates();
  if (book !== undefined) {
    if (!book || typeof book !== "object" || Array.isArray(book)) {
      problems.push("book.json: must be a JSON object.");
    } else {
      for (const field of ["title", "author", "part", "chapter", "translator", "turnHint"] as const) {
        if (typeof book[field] !== "string") problems.push(`book.json: needs "${field}".`);
      }
      if (!Array.isArray(book.edition) || book.edition.length === 0 || !book.edition.every((line) => typeof line === "string")) {
        problems.push('book.json: "edition" must be a list of lines.');
      }
      const page = typeof book.page === "object" && book.page !== null ? book.page : {};
      if (typeof page.heading !== "string") problems.push('book.json: needs "page.heading".');
      if (!Array.isArray(page.paragraphs) || page.paragraphs.length === 0) {
        problems.push("book.json: page.paragraphs must be a list of paragraphs.");
      }
      referenced("book.json", "page.audio", String(page.audio), page.audio);
      const timingBytes = referenced("book.json", "page.timing", String(page.timing), page.timing);
      if (timingBytes && Array.isArray(page.paragraphs)) {
        try {
          parseTiming(JSON.parse(new TextDecoder().decode(timingBytes)), countWords(page.paragraphs));
        } catch (err) {
          problems.push(`${page.timing}: ${(err as Error).message}`);
        }
      }
      // The generated audio: what was made matches what is wanted, and the page's timing is its reading's own.
      problems.push(
        ...checkAudio(source, (shape ?? {}) as unknown as Record<string, unknown>, Array.isArray(page.paragraphs) ? countWords(page.paragraphs) : null, typeof page.audio === "string" ? page.audio : null),
      );
      if (typeof book.plate !== "string" || !plates.includes(book.plate)) {
        problems.push(`book.json: plate names "${book.plate}", but there is no plates/${book.plate} folder.`);
      }
    }
  }

  // --- The list of plates -------------------------------------------------------
  // The marks service accepts marks only for the plates listed here.
  const plateList = json("plates.json") as { plates?: unknown } | null;
  if (plateList !== undefined) {
    if (!plateList || typeof plateList !== "object" || Array.isArray(plateList)) {
      problems.push("plates.json: must be a JSON object.");
    } else if (!Array.isArray(plateList.plates)) {
      problems.push("plates.json: plates must be a list of plate ids.");
    } else {
      const listed = plateList.plates;
      for (const id of plates) {
        if (!listed.includes(id)) problems.push(`plates.json: "${id}" has a folder but is not listed, so it could hold no marks.`);
      }
      for (const id of listed) {
        if (!plates.includes(id)) problems.push(`plates.json: lists "${id}", but there is no plates/${id} folder.`);
      }
    }
  }

  // --- Every plate ------------------------------------------------------------
  for (const id of plates) {
    const dir = `plates/${id}`;
    const metaFile = `${dir}/meta.json`;
    const meta = json(metaFile) as {
      image?: string;
      widthCm?: number;
      heightCm?: number;
      year?: number;
      scene?: string;
      depth?: { file?: string; bits?: number; encoding?: unknown };
      notes?: string;
      links?: unknown;
      narration?: unknown;
      walkin?: unknown;
      world?: { file?: unknown };
      credit?: unknown;
      placeholder?: unknown;
      coverageDeg?: unknown;
      near?: unknown;
      far?: unknown;
      d0?: unknown;
    } | null;
    if (meta === undefined) continue;
    if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
      problems.push(`${metaFile}: must be a JSON object.`);
      continue;
    }

    // Where the plate leads, how it hangs and opens, and what is said in it.
    if (meta.links !== undefined) {
      if (!Array.isArray(meta.links)) problems.push(`${metaFile}: links must be a list.`);
      else {
        if (meta.links.length > LINKS_PER_PLATE) {
          problems.push(`${metaFile}: ${meta.links.length} links; a plate can have at most ${LINKS_PER_PLATE}.`);
        }
        for (const link of meta.links) {
          for (const problem of linkProblems(link, id, plates)) problems.push(`${metaFile}: ${problem}`);
        }
      }
    }
    for (const problem of shapeProblems(meta, shape)) problems.push(`${metaFile}: ${problem}`);
    if (meta.narration !== undefined) referenced(metaFile, "narration", `${dir}/${meta.narration}`, meta.narration);

    // Its walk-in, if it has one: the entry keeps the rules, and the clip is the one the entry was made from.
    if (meta.walkin !== undefined) {
      const entryProblems = walkinProblems(meta.walkin);
      for (const problem of entryProblems) problems.push(`${metaFile}: ${problem}`);
      const walkin = (meta.walkin && typeof meta.walkin === "object" ? meta.walkin : {}) as Partial<Walkin>;
      const fileIsPlain = !entryProblems.some((problem) => problem.startsWith("walkin: file"));
      const clip = fileIsPlain ? referenced(metaFile, "walkin.file", `${dir}/${walkin.file}`, walkin.file) : null;
      if (clip) {
        const clipFile = `${dir}/${walkin.file}`;
        // Every MP4 names its kind in its first box.
        const kind = String.fromCharCode(...clip.subarray(4, 8));
        if (kind !== "ftyp") problems.push(`${clipFile} is not an MP4.`);
        if (clip.length > WALKIN_BYTES_LIMIT) {
          problems.push(`${clipFile} is ${(clip.length / 1e6).toFixed(1)} MB; a clip may be ${WALKIN_BYTES_LIMIT / 1e6} MB at the most. Keep fewer seconds, or encode it smaller.`);
        }
        if (typeof walkin.bytes !== "number" || typeof walkin.sha256 !== "string") {
          problems.push(`${metaFile}: walkin: bytes and sha256 are missing. Paste the whole entry npm run walkin:prep prints.`);
        } else {
          const digest = source.digest?.(clipFile) ?? null;
          if (walkin.bytes !== clip.length || (digest !== null && digest !== walkin.sha256)) {
            problems.push(`${clipFile} is not the clip this entry was made from. Run npm run walkin:prep again and paste what it prints.`);
          }
        }
      }
    }

    // A world plate must say which file its world is in.
    if (meta.scene === "world") referenced(metaFile, "world.file", `${dir}/${meta.world?.file}`, meta.world?.file);

    // A real picture must say where it came from and why it may be used: the credits page prints it.
    if (meta.placeholder !== true && (typeof meta.credit !== "string" || meta.credit.trim() === "")) {
      problems.push(`${metaFile}: a picture that is not a placeholder needs a "credit": where it came from and its licence.`);
    }

    for (const field of ["title", "artist"] as const) {
      if (typeof (meta as Record<string, unknown>)[field] !== "string") problems.push(`${metaFile}: needs "${field}".`);
    }
    if (!Number.isFinite(meta.year)) problems.push(`${metaFile}: "year" must be a number.`);
    if (meta.scene !== "flat" && meta.scene !== "relief" && meta.scene !== "world") {
      problems.push(`${metaFile}: "scene" must be "flat", "relief" or "world".`);
    }
    const sized = typeof meta.widthCm === "number" && typeof meta.heightCm === "number" && meta.widthCm > 0 && meta.heightCm > 0;
    if (!sized) problems.push(`${metaFile}: widthCm and heightCm must be positive numbers.`);

    let picture: ImageSize | null = null;
    const pictureBytes = referenced(metaFile, "image", `${dir}/${meta.image}`, meta.image);
    if (pictureBytes) {
      picture = imageSize(pictureBytes);
      if (!picture) problems.push(`${dir}/${meta.image}: is not a PNG or JPEG.`);
      else {
        const long = Math.max(picture.width, picture.height);
        if (long > MAX_TEXTURE) problems.push(`${dir}/${meta.image}: ${long} px on its long side; the limit is ${MAX_TEXTURE}.`);
        if (sized && differs(picture.width / picture.height, meta.widthCm! / meta.heightCm!)) {
          problems.push(
            `${metaFile}: widthCm and heightCm (${ratio(meta.widthCm!, meta.heightCm!)}) do not match the picture's proportions (${ratio(picture.width, picture.height)}).`,
          );
        }
      }
    }

    if (meta.depth) {
      if (meta.depth.bits !== 16) problems.push(`${metaFile}: depth.bits must be 16.`);
      if (meta.depth.encoding !== undefined && meta.depth.encoding !== "depth" && meta.depth.encoding !== "disparity") {
        problems.push(`${metaFile}: depth.encoding must be "depth" or "disparity".`);
      }
      const depthBytes = referenced(metaFile, "depth.file", `${dir}/${meta.depth.file}`, meta.depth.file);
      if (depthBytes) {
        const depth = imageSize(depthBytes);
        const path = `${dir}/${meta.depth.file}`;
        if (!depth || depth.bitDepth !== 16 || depth.colourType !== 0) {
          problems.push(`${path}: must be a 16-bit greyscale PNG. Make it with npm run depth.`);
        } else if (depth.interlaced) {
          problems.push(`${path}: must not be interlaced; the decoder reads plain rows only.`);
        } else if (picture && differs(depth.width / depth.height, picture.width / picture.height)) {
          problems.push(
            `${path}: its proportions (${ratio(depth.width, depth.height)}) differ from the picture's (${ratio(picture.width, picture.height)}). They must share the same framing.`,
          );
        }
      }
    }

    if (meta.notes !== undefined) {
      const notesFile = `${dir}/${meta.notes}`;
      if (referenced(metaFile, "notes", notesFile, meta.notes)) {
        const notes = json(notesFile);
        if (!Array.isArray(notes)) {
          if (notes !== undefined) problems.push(`${notesFile}: must be a list of notes.`);
          continue;
        }
        if (notes.length > NOTES_PER_PLATE) {
          problems.push(`${notesFile}: ${notes.length} notes; a plate can have at most ${NOTES_PER_PLATE}.`);
        }
        const seen = new Set<string>();
        for (const note of notes) {
          for (const problem of noteProblems(note)) problems.push(`${notesFile}: ${problem}`);
          const noteId = (note as { id?: unknown })?.id;
          if (typeof noteId === "string") {
            if (seen.has(noteId)) problems.push(`${notesFile}: note id "${noteId}" is used more than once.`);
            seen.add(noteId);
          }
        }
      }
    }
  }

  return problems;
}
