import { SRGBColorSpace, Texture } from "three";
import { TUNABLES } from "../tunables.js";
import { type Grey16, decodeGrey16Png } from "./png16.js";
import { LINKS_PER_PLATE, MAX_TEXTURE, NOTES_PER_PLATE, type Note, type PlateLink, linkProblems, noteProblems, shapeProblems } from "./rules.js";

/**
 * Everything the experience shows or says is data under /content, fetched as
 * static files. Nothing here calls a service.
 */

export interface BookContent {
  title: string;
  author: string;
  /** Lines of the half-title, facing the title page. */
  edition: string[];
  part: string;
  chapter: string;
  translator: string;
  /** Printed at the foot of the title page; it teaches the one gesture. */
  turnHint: string;
  page: {
    heading: string;
    paragraphs: string[];
    /** Narration clip and its timing file, relative to /content. */
    audio: string;
    timing: string;
  };
  /** Id of the plate on the facing page: a folder under /content/plates. */
  plate: string;
}

export interface PlateMeta {
  id: string;
  title: string;
  artist: string;
  year: number;
  /** The picture, relative to the plate's folder. No larger than 4096 px on its long side. */
  image: string;
  /** Size of the picture as supplied, after any crop. */
  widthCm: number;
  heightCm: number;
  scene: "flat" | "relief" | "world";
  /** The depth map. It must share the picture's framing and proportions. */
  depth?: {
    file: string;
    /** Must be 16. 8-bit depth shows as steps. */
    bits: number;
    whiteIsFar: boolean;
  };
  /** The plate's notes file, if it has one. */
  notes?: string;
  /** Where a ribbon inside this plate leads, and what it says. One link is shown. */
  links?: PlateLink[];
  /**
   * This plate's own shape, where it should differ from the shared tunables:
   * the angle it wraps to, the distances its depth maps to, and how far away
   * it hangs when flat. A squarer canvas wants a smaller coverage.
   */
  coverageDeg?: number;
  near?: number;
  far?: number;
  d0?: number;
  /** A clip spoken once inside this plate, relative to the plate's folder. */
  narration?: string;
  /** True while the picture is a generated stand-in. */
  placeholder?: boolean;
}

export interface Plate {
  id: string;
  meta: PlateMeta;
  /** The picture, decoded. It is not on the GPU until a scene draws it, and leaves when that scene is disposed. */
  texture: Texture;
  /** The link the ribbon follows, if the plate has a good one. */
  link: PlateLink | null;
  /** Checked notes, at most NOTES_PER_PLATE. */
  notes: Note[];
  /** Null for a plate with no depth map; it then opens as a flat, wrapped canvas. */
  depth: Grey16 | null;
}

export const contentUrl = (file: string): string => `./content/${file}`;

export async function loadJson(file: string): Promise<unknown> {
  const response = await fetch(contentUrl(file));
  if (!response.ok) {
    throw new Error(`Could not load content/${file}: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

function requireFields(value: unknown, file: string, fields: Record<string, "string" | "number" | "array" | "object">): void {
  if (!value || typeof value !== "object") throw new Error(`content/${file} must be a JSON object.`);
  for (const [key, kind] of Object.entries(fields)) {
    const field = (value as Record<string, unknown>)[key];
    const ok = kind === "array" ? Array.isArray(field) && field.length > 0 : typeof field === kind && field !== null;
    if (!ok) throw new Error(`content/${file} needs "${key}" (${kind}).`);
  }
}

export async function loadBook(): Promise<BookContent> {
  const file = "book.json";
  const book = await loadJson(file);
  requireFields(book, file, {
    title: "string",
    author: "string",
    edition: "array",
    part: "string",
    chapter: "string",
    translator: "string",
    turnHint: "string",
    page: "object",
    plate: "string",
  });
  requireFields((book as BookContent).page, `${file} "page"`, {
    heading: "string",
    paragraphs: "array",
    audio: "string",
    timing: "string",
  });
  return book as BookContent;
}

export async function loadPlate(id: string): Promise<Plate> {
  const file = `plates/${id}/meta.json`;
  const meta = (await loadJson(file)) as PlateMeta;
  requireFields(meta, file, {
    title: "string",
    artist: "string",
    year: "number",
    image: "string",
    widthCm: "number",
    heightCm: "number",
    scene: "string",
  });

  // decode() finishes the JPEG work before the texture is first drawn.
  const image = new Image();
  image.src = contentUrl(`plates/${id}/${meta.image}`);
  const [depth, notes] = await Promise.all([loadDepth(id, meta), loadNotes(id, meta), image.decode()]);

  let source: HTMLImageElement | HTMLCanvasElement = image;
  const longSide = Math.max(image.naturalWidth, image.naturalHeight);
  if (longSide > MAX_TEXTURE) {
    console.warn(`[content] ${file}: the picture is ${longSide} px on its long side; drawing it at ${MAX_TEXTURE}. Supply it no larger than that.`);
    const scale = MAX_TEXTURE / longSide;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    source = canvas;
  }

  const pictureAspect = image.naturalWidth / image.naturalHeight;
  if (Math.abs(pictureAspect / (meta.widthCm / meta.heightCm) - 1) > 0.02) {
    console.warn(`[content] ${file}: widthCm and heightCm do not match the picture's proportions (${pictureAspect.toFixed(3)}).`);
  }
  if (depth && Math.abs(depth.width / depth.height / pictureAspect - 1) > 0.02) {
    console.warn(`[content] ${file}: the depth map and the picture have different proportions. They must share the same framing.`);
  }

  for (const problem of shapeProblems(meta, TUNABLES)) console.warn(`[content] ${file}: ${problem} The shared value is used.`);

  const texture = new Texture(source);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { id, meta, texture, depth, notes, link: firstLink(id, meta) };
}

/** The link a plate's ribbon follows. A link that breaks a rule is left out, with a console message. */
function firstLink(id: string, meta: PlateMeta): PlateLink | null {
  const links = Array.isArray(meta.links) ? meta.links : [];
  if (links.length > LINKS_PER_PLATE) {
    console.warn(`[content] plates/${id}/meta.json: ${links.length} links; only the first is shown.`);
  }
  for (const link of links) {
    // Whether the plate it leads to exists is found out by fetching it.
    const problems = linkProblems(link, id, [link?.to]);
    for (const problem of problems) console.warn(`[content] plates/${id}/meta.json: ${problem}`);
    if (problems.length === 0) return link;
  }
  return null;
}

/** A plate's notes. A note that breaks a rule is left out, with a console message; it never stops the plate. */
async function loadNotes(id: string, meta: PlateMeta): Promise<Note[]> {
  if (!meta.notes) return [];
  const file = `plates/${id}/${meta.notes}`;
  try {
    const raw = await loadJson(file);
    if (!Array.isArray(raw)) throw new Error("must be a list of notes.");
    const good = raw.filter((note) => {
      const problems = noteProblems(note);
      for (const problem of problems) console.warn(`[content] ${file}: ${problem}`);
      return problems.length === 0;
    }) as Note[];
    return good.slice(0, NOTES_PER_PLATE);
  } catch (err) {
    console.warn(`[content] ${file}: ${(err as Error).message} The plate opens without notes.`);
    return [];
  }
}

async function loadDepth(id: string, meta: PlateMeta): Promise<Grey16 | null> {
  if (!meta.depth) return null;
  if (meta.depth.bits !== 16) {
    throw new Error(`content/plates/${id}/meta.json: depth must be 16-bit, not ${meta.depth.bits}-bit. Run npm run depth on the source file.`);
  }
  const response = await fetch(contentUrl(`plates/${id}/${meta.depth.file}`));
  if (!response.ok) {
    throw new Error(`Could not load the depth map for plate "${id}": ${response.status} ${response.statusText}`);
  }
  return decodeGrey16Png(await response.arrayBuffer());
}
