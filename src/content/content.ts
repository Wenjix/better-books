import { SRGBColorSpace, Texture } from "three";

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
  title: string;
  artist: string;
  year: number;
  /** Size of the real canvas. */
  widthCm: number;
  heightCm: number;
  scene: "flat" | "relief" | "world";
  /** True while plate.jpg is a generated stand-in. */
  placeholder?: boolean;
}

export interface Plate {
  id: string;
  meta: PlateMeta;
  texture: Texture;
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
  const meta = await loadJson(file);
  requireFields(meta, file, {
    title: "string",
    artist: "string",
    year: "number",
    widthCm: "number",
    heightCm: "number",
    scene: "string",
  });

  // decode() finishes the JPEG work before the texture is first drawn.
  const image = new Image();
  image.src = contentUrl(`plates/${id}/plate.jpg`);
  await image.decode();

  const texture = new Texture(image);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { id, meta: meta as PlateMeta, texture };
}
