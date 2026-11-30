import { SRGBColorSpace, Texture } from "three";
import { faultOn, takePictureFault } from "../dev/faults.js";
import { problems } from "../platform/problems.js";
import { TUNABLES } from "../tunables.js";
import { type Grey16, decodeGrey16Png } from "./png16.js";
import { DEADLINES, withTimeout } from "./timeout.js";
import { LINKS_PER_PLATE, MAX_TEXTURE, NOTES_PER_PLATE, type Note, type PlateLink, linkProblems, noteProblems, shapeProblems } from "./rules.js";
import { type Walkin, readWalkin, walkinProblems } from "../walkin/meta.js";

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
  /** An earlier passage whose completed leaf earns a reusable reading room. */
  roomPassage?: { room: string; chapter: string; title: string; setting: string; text: string; source: string };
  page: {
    heading: string;
    paragraphs: string[];
    /** Narration clip and its timing file, relative to /content. */
    audio: string;
    timing: string;
  };
  /** Id of the plate on the facing page: a folder under /content/plates. */
  plate: string;
  /** Where the text comes from and why it may be used. Shown on the credits page. */
  textCredit?: string;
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
    /** Linear distance or inverse distance; omitted maps keep the legacy disparity mapping. */
    encoding?: "depth" | "disparity";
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
  /** For the "world" scene type: the splat file, relative to the plate's folder. */
  world?: { file: string };
  /** Where the picture comes from and why it may be used. Shown on the credits page; required once it is no placeholder. */
  credit?: string;
  /** A clip that carries the painting on from the picture, as `npm run walkin:prep` prints it, with its words. */
  walkin?: Walkin;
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
  /**
   * How the plate will really be shown, after every step down: a world falls
   * to a relief if it cannot be had, and a relief with no depth to a flat canvas.
   */
  kind: "world" | "relief" | "flat";
  /** Checked notes, at most NOTES_PER_PLATE. */
  notes: Note[];
  /** Null for a plate with no depth map; it then opens as a flat, wrapped canvas. */
  depth: Grey16 | null;
  /** The plate's walk-in, if its meta.json has a good one. The clip itself is fetched later, and only if it is on offer. */
  walkin?: Walkin | null;
}

export const contentUrl = (file: string): string => `./content/${file}`;

export async function loadJson(file: string, deadline: number = DEADLINES.json): Promise<unknown> {
  const load = fetch(contentUrl(file)).then((response) => {
    if (!response.ok) throw new Error(`Could not load content/${file}: ${response.status} ${response.statusText}`);
    return response.json();
  });
  return withTimeout(load, deadline, `content/${file}`);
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
  const { roomPassage } = book as BookContent;
  if (roomPassage !== undefined) {
    requireFields(roomPassage, `${file} "roomPassage"`, {
      room: "string", chapter: "string", title: "string", setting: "string", text: "string", source: "string",
    });
  }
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

  // Without its picture there is no plate: this is the one failure that is passed on.
  // decode() finishes the JPEG work before the texture is first drawn.
  if (takePictureFault()) throw new Error(`the picture for plate "${id}" was made to fail (?fail=image)`);
  const image = new Image();
  image.src = contentUrl(`plates/${id}/${meta.image}`);
  const picture = withTimeout(image.decode(), DEADLINES.picture, `the picture for plate "${id}"`).catch((err) => {
    throw new Error(`the picture for plate "${id}" did not load: ${(err as Error).message || "it could not be decoded"}`);
  });
  const [depth, notes, kind] = await Promise.all([loadDepth(id, meta), loadNotes(id, meta), sceneKind(id, meta), picture]);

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
  if (meta.walkin !== undefined) for (const problem of walkinProblems(meta.walkin)) console.warn(`[content] ${file}: ${problem} The plate opens without its walk-in.`);

  const texture = new Texture(source);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  // A relief with no depth to make it from is a flat canvas.
  return { id, meta, texture, depth, notes, link: firstLink(id, meta), kind: kind === "relief" && !depth ? "flat" : kind, walkin: readWalkin(meta) };
}

/**
 * Which scene a plate gets. A world is tried first where one is asked for;
 * the renderer it needs is fetched only then. If it cannot be had, the plate
 * steps down to its relief.
 */
async function sceneKind(id: string, meta: PlateMeta): Promise<"world" | "relief" | "flat"> {
  if (meta.scene !== "world") return meta.scene === "flat" ? "flat" : "relief";
  try {
    const world = await import("../world/world.js");
    await world.prepareWorld(id, meta);
    return "world";
  } catch (err) {
    problems.note(`The world for plate "${id}" cannot be shown; it opens as a relief.`, err);
    return "relief";
  }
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
    const raw = await loadJson(file, DEADLINES.notes);
    if (!Array.isArray(raw)) throw new Error("must be a list of notes.");
    const good = raw.filter((note) => {
      const problems = noteProblems(note);
      for (const problem of problems) console.warn(`[content] ${file}: ${problem}`);
      return problems.length === 0;
    }) as Note[];
    return good.slice(0, NOTES_PER_PLATE);
  } catch (err) {
    problems.note(`The notes for plate "${id}" did not load; it opens without them.`, err);
    return [];
  }
}

/**
 * A plate's depth map, or null if it has none, wants none, or it cannot be
 * had. A plate without depth opens as a flat canvas: it never fails to open.
 */
async function loadDepth(id: string, meta: PlateMeta): Promise<Grey16 | null> {
  if (!meta.depth || meta.scene === "flat") return null;
  try {
    if (faultOn("depth")) throw new Error("made to fail (?fail=depth)");
    if (meta.depth.bits !== 16) {
      // 8-bit depth shows as steps in the relief, which is worse than no relief.
      throw new Error(`it is ${meta.depth.bits}-bit and must be 16-bit: run npm run depth on the source file`);
    }
    const load = fetch(contentUrl(`plates/${id}/${meta.depth.file}`)).then(async (response) => {
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return decodeGrey16Png(await response.arrayBuffer());
    });
    return await withTimeout(load, DEADLINES.depth, "the depth map");
  } catch (err) {
    problems.note(`The depth for plate "${id}" cannot be used; it opens flat.`, err);
    return null;
  }
}
